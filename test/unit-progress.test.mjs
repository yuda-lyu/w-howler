import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { instances, resetFake, plan1, loadWHowler, tick } from './tools/fakeHowl.mjs'


//規則帳本R5: 進度之值恆為有限數, 時間字串不含NaN、Infinity與負號; seek只收有限數字並夾於0至1
describe('unit-progress', function() {

    let WHowler
    let wh
    let h
    let last //最近一次refresh之內容
    let nRefresh

    before(async function() {
        WHowler = await loadWHowler()
    })

    beforeEach(function() {
        mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
        resetFake()
        last = null
        nRefresh = 0
        wh = new WHowler()
        wh.on('refresh', (s) => {
            last = s
            nRefresh++
        })
        wh.play('a.mp3')
        h = instances[0]
        h.st = 'loaded'
    })

    afterEach(function() {
        mock.timers.reset()
    })


    describe('getSeek與refresh', function() {

        //t, tall => getSeek, refresh
        let oks = [
            [0, 100, { t: 0, tall: 100, r: 0 }, { prog: 0, timeNow: '00:00', timeEnd: '01:40', timeShow: '00:00/01:40' }],
            [0.25, 0.5, { t: 0.25, tall: 0.5, r: 0.5 }, { prog: 50, timeNow: '00:00', timeEnd: '00:00', timeShow: '00:00/00:00' }],
            [25, 100, { t: 25, tall: 100, r: 0.25 }, { prog: 25, timeNow: '00:25', timeEnd: '01:40', timeShow: '00:25/01:40' }],
            [59.9, 119.9, { t: 59.9, tall: 119.9, r: 59.9 / 119.9 }, { prog: 59.9 / 119.9 * 100, timeNow: '00:59', timeEnd: '01:59', timeShow: '00:59/01:59' }],
            [3600, 7265, { t: 3600, tall: 7265, r: 3600 / 7265 }, { prog: 3600 / 7265 * 100, timeNow: '01:00:00', timeEnd: '02:01:05', timeShow: '01:00:00/02:01:05' }],
            [36000, 360000, { t: 36000, tall: 360000, r: 0.1 }, { prog: 10, timeNow: '10:00:00', timeEnd: '100:00:00', timeShow: '10:00:00/100:00:00' }],
        ]
        for (let [t, tall, s, m] of oks) {
            it(`目前${t}秒, 時長${tall}秒`, function() {
                h.t = t
                h.tall = tall
                assert.deepEqual(wh.getSeek(), s)
                tick(55)
                assert.deepEqual(last, m)
            })
        }

        for (let tall of [0, NaN, Infinity, -Infinity, -1, -0.5]) {
            it(`時長為${tall}(不可得)時, 比例與百分比為0, 總長為00:00`, function() {
                h.t = 12
                h.tall = tall
                assert.deepEqual(wh.getSeek(), { t: 12, tall: 0, r: 0 })
                tick(55)
                assert.deepEqual(last, { prog: 0, timeNow: '00:12', timeEnd: '00:00', timeShow: '00:12/00:00' })
            })
        }

        //howler之目前秒數以經過時間推算, 於結尾處可大於時長
        let ends = [
            [100, 100, '01:40'],
            [100.001, 100, '01:40'],
            [161, 100, '01:40'],
            [1e9, 100, '01:40'],
            [0.51, 0.3, '00:00'],
            [7300, 7265, '02:01:05'],
        ]
        for (let [t, tall, ct] of ends) {
            it(`目前${t}秒而時長${tall}秒者, 視為位於結尾: 秒數為時長, 比例1, 百分比100, 時間字串兩端相同`, function() {
                h.t = t
                h.tall = tall
                assert.deepEqual(wh.getSeek(), { t: tall, tall, r: 1 })
                tick(55)
                assert.deepEqual(last, { prog: 100, timeNow: ct, timeEnd: ct, timeShow: `${ct}/${ct}` })
            })
        }

        for (let t of [NaN, Infinity, -Infinity, -1, -0.5, -0]) {
            it(`目前秒數為${Object.is(t, -0) ? '-0' : t}時視為0`, function() {
                h.t = t
                h.tall = 100
                assert.deepEqual(wh.getSeek(), { t: 0, tall: 100, r: 0 })
                tick(55)
                assert.deepEqual(last, { prog: 0, timeNow: '00:00', timeEnd: '01:40', timeShow: '00:00/01:40' })
            })
        }

        it('howler給予非數字時getSeek為null, 不發refresh', function() {
            h.tall = 100
            h.t = h
            assert.equal(wh.getSeek(), null)
            h.t = 1
            h.tall = undefined
            assert.equal(wh.getSeek(), null)
            tick(200)
            assert.equal(nRefresh, 0)
        })

        it('howler取秒數拋錯時getSeek為null, 不外拋', function() {
            resetFake({ errSeek: new Error('x') })
            assert.equal(wh.getSeek(), null)
            tick(200)
            assert.equal(nRefresh, 0)
        })

    })


    describe('seek', function() {

        beforeEach(function() {
            h.loaded(200) //走載入流程, 使howler開始播放而有聲音代號
            tick(3)
            h.calls.length = 0
        })

        for (let [r, t] of [[0, 0], [0.25, 50], [1, 200], [-0.5, 0], [-0, 0], [1.0001, 200], [5, 200]]) {
            it(`比例${Object.is(r, -0) ? '-0' : r}跳至${t}秒, 並另發一次refresh`, function() {
                h.tall = 200
                wh.seek(r)
                assert.deepEqual(h.calls.at(-1), ['seek', t, 1001])
                assert.equal(nRefresh, 0)
                tick(1)
                assert.equal(nRefresh, 1)
                tick(10)
                assert.equal(nRefresh, 1)
                assert.equal(last.prog, t / 200 * 100)
            })
        }

        it('跳轉之秒數恰等於howler之聲音代號者照常跳轉', function() {
            h.tall = 2002
            wh.seek(0.5)
            assert.equal(h.t, 1001)
            tick(1)
            assert.equal(last.timeNow, '16:41')
        })

        it('載入中即暫停而尚未播放過者, 載入後跳轉即為新位置, 續播時由該處起播', function() {
            wh.play('http://x/a.mp3')
            let h1 = instances.at(-1)
            wh.pause()
            h1.loaded(200)
            assert.equal(h1.count('play'), 0)
            wh.seek(0.5)
            assert.deepEqual(h1.calls, [])
            assert.deepEqual(wh.getSeek(), { t: 100, tall: 200, r: 0.5 })
            wh.resume()
            tick(3)
            assert.deepEqual(h1.calls, [['seek', 100], ['play']], '起播前即已跳轉')
            assert.equal(h1.t, 100)
            assert.equal(h1.on1, true)
        })

        //lockedNew, 已要求播放而howler尚未實際開始之音源
        let lockedNew = () => {
            resetFake({ lock: true })
            wh.play('http://x/a.mp3')
            let h1 = instances.at(-1)
            h1.loaded(200)
            tick(3)
            assert.equal(h1.count('play'), 1, '前提: 已要求播放')
            nRefresh = 0
            return h1
        }

        it('已要求播放而howler尚未實際開始時跳轉者, 位置即為新位置, 開始後套用', function() {
            let h1 = lockedNew()
            wh.seek(0.5)
            assert.deepEqual(wh.getSeek(), { t: 100, tall: 200, r: 0.5 })
            tick(1)
            assert.equal(nRefresh, 1)
            assert.equal(last.prog, 50)
            assert.equal(h1.count('seek'), 0)
            h1.unlock()
            tick(3)
            assert.deepEqual(h1.calls, [['play'], ['seek', 100, 1001]])
            assert.equal(h1.t, 100)
            h1.t = 101
            assert.equal(wh.getSeek().t, 101, '套用之後改取howler之位置')
        })

        it('howler尚未實際開始時連續跳轉者, 取最後一次, 只向howler跳轉一次', function() {
            let h1 = lockedNew()
            wh.seek(0.75)
            tick(20)
            wh.seek(0.1)
            assert.equal(wh.getSeek().t, 20)
            h1.unlock()
            tick(3)
            assert.deepEqual(h1.calls, [['play'], ['seek', 20, 1001]])
        })

        it('howler尚未實際開始時跳轉而隨即換曲者, 新音源由頭播放', function() {
            let h1 = lockedNew()
            wh.seek(0.5)
            wh.play('http://x/b.mp3')
            h1.unlock()
            let h2 = instances.at(-1)
            h2.loaded(100)
            tick(3)
            assert.deepEqual(h2.calls, [['play']])
            assert.equal(h1.count('seek'), 0)
            assert.equal(wh.getSeek().t, 0)
        })

        it('howler實際開始之前跳轉並暫停者, 開始後即暫停而位置為新位置, 其後續播由該處起播', function() {
            let h1 = lockedNew()
            wh.seek(0.5)
            wh.pause()
            h1.unlock()
            tick(3)
            assert.deepEqual(h1.calls, [['play'], ['pause', 1001]])
            assert.equal(h1.on1, false)
            assert.equal(wh.getSeek().t, 100)
            wh.resume()
            tick(3)
            assert.deepEqual(h1.calls.at(-1), ['play', 1001])
            assert.equal(h1.t, 100)
        })

        for (let html5 of [false, true]) {

            //playingNew, 播放中之音源
            let playingNew = () => {
                resetFake({ html5 })
                wh.play('http://x/a.mp3')
                let h1 = instances.at(-1)
                h1.loaded(200)
                tick(3)
                assert.equal(h1.on1, true, '前提: 播放中')
                h1.calls.length = 0
                return h1
            }
            let nm = html5 ? 'HTML5' : 'Web Audio'

            it(`${nm}: 播放中跳轉後隨即暫停者, 停在新位置, 續播時由該處起播`, function() {
                let h1 = playingNew()
                wh.seek(0.5)
                wh.pause()
                assert.equal(wh.getSeek().t, 100)
                tick(5)
                assert.equal(h1.on1, false, '已暫停, 不因跳轉而再播放')
                assert.equal(h1.t, 100)
                assert.equal(wh.getSeek().t, 100)
                wh.resume()
                tick(5)
                assert.equal(h1.on1, true)
                assert.equal(h1.count('play'), 1)
                assert.equal(h1.t, 100)
            })

            it(`${nm}: 播放中跳轉後隨即暫停再跳轉者, 停在後一次之位置`, function() {
                let h1 = playingNew()
                wh.seek(0.5)
                wh.pause()
                wh.seek(0.25)
                assert.equal(wh.getSeek().t, 50)
                tick(5)
                assert.deepEqual([h1.on1, wh.getSeek().t], [false, 50])
                wh.resume()
                tick(5)
                assert.deepEqual([h1.on1, h1.t, wh.getSeek().t], [true, 50, 50])
            })

            it(`${nm}: 播放中跳轉後隨即暫停並續播者, 自新位置繼續, 不重複起播`, function() {
                let h1 = playingNew()
                wh.seek(0.5)
                wh.pause()
                wh.resume()
                tick(5)
                assert.deepEqual(h1.calls, [['seek', 100, 1001]])
                assert.deepEqual([h1.on1, h1.t], [true, 100])
                h1.t = 101
                assert.equal(wh.getSeek().t, 101, '完成之後改取howler之位置')
            })

            it(`${nm}: 播放中跳轉後隨即停止或換曲者, 不影響其後`, function() {
                playingNew()
                wh.seek(0.5)
                wh.play('http://x/b.mp3')
                let h2 = instances.at(-1)
                h2.loaded(100)
                tick(5)
                assert.deepEqual(h2.calls, [['play']])
                assert.equal(wh.getSeek().t, 0)
            })

        }

        it('播畢時howler先歸零才送達end, 其間位置為時長而不回到0', function() {
            h.tall = 200
            h.t = 199
            h.ended()
            assert.deepEqual(wh.getSeek(), { t: 200, tall: 200, r: 1 })
            tick(3)
            assert.equal(wh.getSeek(), null)
        })

        it('跳至開頭而howler須重新緩衝時, 位置為0而非時長', function() {
            let h1 = lockedNew()
            h1.unlock()
            tick(3)
            wh.seek(0)
            tick(3)
            h1.on1 = false
            h1.st = 'loading'
            assert.deepEqual(wh.getSeek(), { t: 0, tall: 200, r: 0 })
        })

        it('續播之後才收到先前暫停之事件者, 不當成已暫停: 其後之跳轉與暫停照常', function() {
            let h1 = lockedNew()
            h1.unlock()
            tick(3)
            wh.pause()
            wh.resume()
            tick(3)
            h1.calls.length = 0
            h1.fire('pause', 1001)
            tick(3)
            assert.deepEqual(h1.calls, [], '仍為播放中, 不重複起播')
            plan1({ html5: true })
            wh.seek(0.5)
            wh.pause()
            tick(5)
            assert.deepEqual([h1.on1, h1.t], [false, 100])
        })

        it('起播前跳轉之事件遲至其後播放中之跳轉完成之前才送達者, 不當成已完成: 隨即暫停仍停住', function() {
            let h1 = lockedNew()
            h1.unlock()
            tick(3)
            wh.pause()
            wh.seek(0.25)
            tick(3)
            plan1({ html5: true, msSeek: 4, msPlay: 6 })
            wh.resume()
            tick(2)
            assert.equal(h1.on1, true, '前提: 已播放而該跳轉之事件尚未送達')
            wh.seek(0.5)
            tick(3)
            assert.equal(h1.on1, false, '前提: 該事件已送達, 而播放中之跳轉尚未完成')
            wh.pause()
            tick(10)
            assert.deepEqual([h1.on1, h1.t, wh.getSeek().t], [false, 100, 100])
        })

        it('起播前跳轉之事件遲至其後之續播完成之前才送達者, 不當成已開始播放: 其間之跳轉於開始後才套用', function() {
            let h1 = lockedNew()
            h1.unlock()
            tick(3)
            wh.pause()
            wh.seek(0.25)
            tick(3)
            h1.calls.length = 0
            plan1({ lock: true })
            wh.resume()
            wh.seek(0.5)
            h1.fire('seek', 1001)
            tick(3)
            assert.deepEqual(h1.calls, [['seek', 50, 1001], ['play', 1001]])
            h1.unlock()
            tick(3)
            assert.deepEqual(h1.calls.at(-1), ['seek', 100, 1001])
        })

        it('換曲或停止之後才收到暫停或跳轉之事件者, 不影響其後', function() {
            let h1 = lockedNew()
            h1.unlock()
            tick(3)
            wh.pause()
            wh.resume()
            h1.fire('pause', 1001)
            h1.fire('seek', 1001)
            wh.stop()
            h1.calls.length = 0
            tick(5)
            assert.deepEqual(h1.calls, [])
        })

        it('已暫停者howler亦未播放, 位置仍取howler者', function() {
            h.tall = 200
            h.t = 30
            wh.pause()
            assert.equal(wh.getSeek().t, 30)
            tick(3)
            assert.equal(wh.getSeek().t, 30)
        })

        it('暫停中跳轉者位置即為新位置, 續播時才向howler跳轉, howler其後之位置照常反映', function() {
            h.tall = 200
            wh.pause()
            tick(3)
            wh.seek(0.5)
            assert.equal(h.count('seek'), 0)
            assert.equal(wh.getSeek().t, 100)
            tick(1)
            assert.equal(last.prog, 50)
            wh.resume()
            assert.deepEqual(h.calls.slice(-2), [['seek', 100, 1001], ['play', 1001]])
            tick(3)
            h.t = 105
            assert.equal(wh.getSeek().t, 105)
        })

        it('暫停中連續跳轉者, 續播時只向howler跳轉一次, 為最後一次之位置', function() {
            h.tall = 200
            wh.pause()
            tick(3)
            h.calls.length = 0
            for (let r of [0.3, 0.1, 0.3, 0.25]) {
                wh.seek(r)
            }
            tick(3)
            wh.resume()
            tick(3)
            assert.deepEqual(h.calls, [['seek', 50, 1001], ['play', 1001]])
            wh.pause()
            wh.resume()
            tick(3)
            assert.equal(h.count('seek'), 1, '已套用者不再跳轉')
        })

        it('暫停中跳轉而續播時howler之seek拋錯者, 不外拋而照常播放, 位置改取howler者, 其後之跳轉與暫停照常', function() {
            h.tall = 200
            h.t = 30
            wh.pause()
            wh.seek(0.5)
            let seek = h.seek
            h.seek = function(...args) {
                if (args.length > 0) {
                    throw new Error('x')
                }
                return seek.call(this)
            }
            wh.resume()
            tick(3)
            assert.equal(h.on1, true)
            assert.equal(wh.getSeek().t, 30)
            h.seek = seek
            wh.seek(0.5)
            tick(3)
            wh.pause()
            assert.deepEqual([h.on1, h.t], [false, 100])
        })

        it('待套用之跳轉於howler拋錯時不外拋, 播放照常, 位置改取howler者', function() {
            let h1 = lockedNew()
            wh.seek(0.5)
            let seek = h1.seek
            let n = 0
            h1.seek = function(...args) {
                if (args.length > 0) {
                    n++
                    throw new Error('x')
                }
                return seek.call(this)
            }
            let errs = []
            wh.on('error', (m) => errs.push(m))
            h1.unlock()
            tick(3)
            assert.equal(n, 1, '前提: 已向howler跳轉而拋錯')
            assert.deepEqual(errs, [])
            assert.equal(h1.on1, true)
            assert.equal(wh.getSeek().t, 0)
        })

        it('待套用之跳轉而開始播放時, 暫停拋錯致本次收尾者, 不再向howler跳轉', function() {
            let h1 = lockedNew()
            wh.seek(0.5)
            wh.pause()
            h1.pause = () => {
                throw new Error('x')
            }
            let errs = []
            wh.on('error', (m) => errs.push(m.err.message))
            h1.unlock()
            tick(3)
            assert.deepEqual(errs, ['can not play'])
            assert.equal(h1.count('seek'), 0)
            assert.equal(wh.getState(), null)
        })

        for (let r of [undefined, null, '', '0.5', true, false, NaN, Infinity, -Infinity, [], [0.5], {}]) {
            it(`非有限數字(${typeof r} ${JSON.stringify(r)} ${String(r)})時不動作`, function() {
                h.t = 30
                h.tall = 200
                wh.seek(r)
                tick(10)
                assert.equal(h.count('seek'), 0)
                assert.equal(h.t, 30)
                assert.equal(nRefresh, 0)
            })
        }

        for (let tall of [0, NaN, Infinity]) {
            it(`時長為${tall}(不可得)時不動作`, function() {
                h.tall = tall
                wh.seek(0.5)
                tick(10)
                assert.equal(h.count('seek'), 0)
                assert.equal(nRefresh, 0)
            })
        }

        //breakSeek, 使howler之跳轉拋錯, 取秒數照常
        let breakSeek = () => {
            let seek = h.seek
            h.seek = function(...args) {
                if (args.length > 0) {
                    throw new Error('x')
                }
                return seek.call(this)
            }
        }

        it('howler之seek拋錯時不外拋, 亦不另發refresh', function() {
            h.tall = 200
            breakSeek()
            wh.seek(0.5)
            assert.equal(wh.getState(), 'loaded')
            tick(40)
            assert.equal(nRefresh, 0)
            tick(20)
            assert.equal(nRefresh, 1)
        })

        it('前一次跳轉所排之refresh, 不因其後拋錯之跳轉而取消', function() {
            h.tall = 200
            wh.seek(0.5)
            breakSeek()
            wh.seek(0.25)
            tick(40)
            assert.equal(nRefresh, 1)
            assert.equal(last.prog, 50)
        })

        it('同一輪內連續多次seek只另發一次refresh, 內容為最後一次之位置; 不同輪者各發一次', function() {
            h.tall = 200
            for (let r of [0.1, 0.2, 0.75]) {
                wh.seek(r)
            }
            assert.deepEqual(wh.getSeek(), { t: 150, tall: 200, r: 0.75 }, '位置即為最後一次者')
            tick(20)
            assert.deepEqual(h.calls, [['seek', 20, 1001], ['seek', 150, 1001]], 'howler完成前一次之後, 只轉給最後一次')
            assert.equal(h.t, 150)
            assert.equal(nRefresh, 1)
            assert.equal(last.prog, 75)
            wh.seek(0.25)
            tick(20)
            assert.equal(nRefresh, 2)
            assert.equal(last.prog, 25)
        })

        it('於refresh監聽函數內呼叫seek不遞迴', function() {
            h.tall = 200
            let ns = []
            wh.on('refresh', () => {
                ns.push(ns.length)
                if (ns.length < 50) { //上限, 使未延後者以紅案現形而非無窮迴圈
                    wh.seek(0.5)
                }
            })
            for (let i = 0; i < 100 && ns.length === 0; i++) {
                tick(1)
            }
            assert.equal(ns.length, 1)
        })

    })

})
