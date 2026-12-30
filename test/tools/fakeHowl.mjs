import { mock } from 'node:test'
import hw from 'howler'


//替身Howl, 供單元測試於Node內執行: 記錄呼叫, 並由測試自行觸發load、loaderror、playerror、end
//  須先於src/WHowler.mjs匯入(其於載入時取hw.Howl), 故各測試檔以本檔所匯出之loadWHowler取得WHowler
//  與真howler相同者: 建構途中所發之事件只有建構時給予之監聽函數收得到; 事件一律以setTimeout 0非同步送達; 卸載後之遲到事件仍會送達
//  另仿真howler之play與pause: 已在播放之代號再play者不發play事件, plan.lock為true者(瀏覽器尚未允許出聲)play與pause皆待unlock才生效, 未給代號之play一律另起一個聲音; 播放未實際開始(plan.lock)時之seek遺失(同HTML5); 跳轉後發seek事件, plan.html5為true者播放中之跳轉先停下, 至該事件前才另行播放, 其間之pause因而被蓋過; plan.msPlay、plan.msSeek為上述另行播放、非播放中跳轉之事件所延後之毫秒數(瀏覽器會延後巢狀之計時器, 故先發出之seek事件可晚於其後之play事件送達)
//  與真howler不同者: 不載入也不播放, 時間與時長由測試直接指定; 真howler與真音訊之行為由unit-browser-play.test.mjs驗


//instances, 依建立次序之全部替身
let instances = []


//plan, 下一個(與其後)替身之行為, 由測試指定, 每案以resetFake還原
let plan = {}


class FakeHowl {

    constructor(o) {
        this.opt = o
        this.calls = []
        this.st = 'loading'
        this.t = 0
        this.tall = 0
        this.kpFn = { load: [], loaderror: [], playerror: [], end: [], play: [], pause: [], seek: [] }
        this.on1 = false //代號1001之聲音是否播放中
        this.nSound = 0 //已起之聲音數
        this.waits = [] //plan.lock時待unlock之動作
        for (let k in this.kpFn) {
            if (typeof o[`on${k}`] === 'function') {
                this.kpFn[k].push(o[`on${k}`])
            }
        }
        instances.push(this)
        if (plan.errNew) {
            throw plan.errNew
        }
        if (plan.failInNew) {
            this.st = 'unloaded'
            this.fire('loaderror', null, plan.failInNew)
        }
    }

    on(k, f) {
        this.kpFn[k].push(f)
        return this
    }

    //fire, 觸發事件, 取觸發當下之監聽函數, 以setTimeout 0送達
    fire(k, ...args) {
        this.fireLate(0, k, ...args)
    }

    //fireLate, 同fire而延後ms毫秒
    fireLate(ms, k, ...args) {
        for (let f of this.kpFn[k]) {
            setTimeout(() => f.call(this, ...args), ms)
        }
    }

    //loaded, 載入完成
    loaded(tall) {
        this.st = 'loaded'
        this.tall = tall
        this.fire('load', null)
    }

    //ended, 播畢: 同howler, 先停止並歸零, 其後才送達end事件
    ended() {
        this.fire('end', 1001)
        this.on1 = false
        this.t = 0
    }

    //unlock, 瀏覽器允許出聲, 依序執行先前之play與pause
    unlock() {
        plan.lock = false
        for (let f of this.waits.splice(0)) {
            f()
        }
    }

    count(name) {
        return this.calls.filter((c) => c[0] === name).length
    }

    play(...args) {
        this.calls.push(['play', ...args])
        if (plan.errPlay) {
            throw plan.errPlay
        }
        if (args.length === 0) {
            this.nSound++
        }
        else if (this.on1) {
            return 1001
        }
        let f = () => {
            this.on1 = true
            this.fire('play', 1001)
        }
        plan.lock ? this.waits.push(f) : f()
        return 1001
    }

    playing() {
        return this.on1
    }

    pause(...args) {
        this.calls.push(['pause', ...args])
        let f = () => {
            this.on1 = false
            this.fire('pause', 1001)
        }
        plan.lock ? this.waits.push(f) : f()
        return this
    }

    stop(...args) {
        this.calls.push(['stop', ...args])
        return this
    }

    unload() {
        this.calls.push(['unload'])
        if (plan.errUnload) {
            throw plan.errUnload
        }
        this.st = 'unloaded'
        this.on1 = false
        return null
    }

    seek(...args) {
        if (args.length === 0) {
            if (plan.errSeek) {
                throw plan.errSeek
            }
            return this.t
        }
        this.calls.push(['seek', ...args])
        if (args.length === 1 && args[0] === 1001) { //同howler, 只給一個引數而恰等於聲音代號者為查詢
            return this.t
        }
        if (plan.lock) {
            return this
        }
        this.t = args[0]
        if (plan.html5 && this.on1) {
            this.on1 = false
            setTimeout(() => {
                this.on1 = true
                this.fire('seek', 1001)
            }, plan.msPlay ?? 0)
            return this
        }
        this.fireLate(plan.msSeek ?? 0, 'seek', 1001)
        return this
    }

    duration() {
        return this.tall
    }

    state() {
        return this.st
    }

}


hw.Howl = FakeHowl


//resetFake, 清空紀錄並指定其後替身之行為
function resetFake(p = {}) {
    instances.length = 0
    plan = p
}


//plan1, 指定既有替身其後之行為, 不清空紀錄
function plan1(p) {
    Object.assign(plan, p)
}


//loadWHowler, 取用替身之WHowler
async function loadWHowler() {
    let m = await import('../../src/WHowler.mjs')
    return m.default
}


//tick, 假時鐘(node:test之mock.timers)逐毫秒推進; 一次推進多毫秒者, 於回呼內再排入之計時器自推進後之時刻起算而不觸發
function tick(ms) {
    for (let i = 0; i < ms; i++) {
        mock.timers.tick(1)
    }
}


export { instances, resetFake, plan1, loadWHowler, tick }
