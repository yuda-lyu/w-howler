import hw from 'howler'
import toString from 'lodash-es/toString.js'
import isNumber from 'lodash-es/isNumber.js'
import isestr from 'wsemi/src/isestr.mjs'
import evem from 'wsemi/src/evem.mjs'
import evEmit from 'wsemi/src/evEmit.mjs'
import getDiag from 'wsemi/src/getDiag.mjs'


let Howl = hw.Howl


//diag, 監聽函數失敗之診斷輸出, 只輸出固定字樣與錯誤類型
let diag = getDiag()


function fmtTime(t) {
    function f2(i) {
        if (i < 10) {
            return '0' + toString(i)
        }
        return toString(i)
    }
    let h = Math.floor(t / 3600)
    let m = Math.floor(t % 3600 / 60)
    let s = Math.floor(t % 3600 % 60)
    let ch = h > 0 ? f2(h) + ':' : ''
    let cm = f2(m) + ':'
    let cs = f2(s)
    return `${ch}${cm}${cs}`
}


//toSec, 秒數; 載入中、串流或來源異常時howler可能給0、NaN或Infinity, 非正之有限數一律為0
function toSec(v) {
    return Number.isFinite(v) && v > 0 ? v : 0
}


//getStrs, 非空字串者原樣回傳, 元素皆為非空字串之非空陣列者回傳副本, 其他為null
//  自索引0起逐項取值檢查, 遇無效(含空洞)即停, 通過者才收入副本, 故長度很大之稀疏陣列亦立即判定
function getStrs(v) {
    if (!Array.isArray(v)) {
        return isestr(v) ? v : null
    }
    let rs = []
    for (let i = 0; i < v.length; i++) {
        let s = v[i]
        if (!isestr(s)) {
            return null
        }
        rs.push(s)
    }
    return rs.length > 0 ? rs : null
}


//genErr, 事件error之err, msg為固定字樣; cause以賦值給予, 因較舊之瀏覽器不收Error之第2參數; 沒有成因者不設此屬性
function genErr(msg, cause) {
    let err = new Error(msg)
    if (cause !== undefined) {
        err.cause = cause
    }
    return err
}


//unload, 卸載howl; howler 2.2.4之unload會先停止播放, 且載入中亦立即生效, 故不需先呼叫stop或輪詢其狀態
function unload(howl) {
    try {
        howl.unload()
    }
    catch (e) {}
}


/**
 * 封裝音頻播放Howler
 *
 * See: {@link https://github.com/goldfire/howler.js/ Howler.js}
 *
 * 一個實例同時只播一個音源，再次呼叫play即停止前一個。停止、播畢或失敗後即無音源，此時getState與getSeek回傳null，seek、pause、resume、stop不動作，亦不再發出refresh
 *
 * 回傳物件之方法：
 *
 * play(src, format)：播放音源。src為網址或base64之data URL，須為非空字串或非空字串陣列(由howler取第一個可播放者)。format為小寫之副檔名，須為非空字串或非空字串陣列，未給或null時為'mp3'，不由網址判斷，故非mp3者(含選檔所得之blob:網址、無副檔名之網址)須給予。輸入無效時發出error，且不停止播放中之音源
 *
 * pause()：暫停，載入中呼叫者於載入完成後不開始播放
 *
 * resume()：由暫停處續播，未暫停時不動作
 *
 * stop()：停止並釋放音源，不發出end，載入中亦可呼叫
 *
 * seek(r)：跳至比例r處，r須為有限數字，小於0視為0，大於1視為1，其他輸入或時長尚不可得時不動作
 *
 * getSeek()：回傳{ t, tall, r }，t為目前秒數(時長可得時不超過tall)，tall為總秒數，r為0至1之比例，時長不可得時(如載入中)tall與r為0；無音源時回傳null
 *
 * getState()：回傳'loading'、'loaded'或'unloaded'；無音源時回傳null
 *
 * on(name, fn)、once(name, fn)、off(name, fn)、emit(name, data)等：同eventemitter3
 *
 * 回傳物件之事件：
 *
 * refresh：有音源時約每50毫秒一次，暫停時亦然，呼叫seek後另發一次(連續呼叫者合為一次，其後隨即停止或換曲者不發)。傳入{ prog, timeNow, timeEnd, timeShow }，prog為0至100之百分比，timeNow與timeEnd為'mm:ss'(滿1小時為'hh:mm:ss')，timeShow為'timeNow/timeEnd'。時長不可得時prog為0，timeEnd為'00:00'
 *
 * end：播畢時一次，無傳入值
 *
 * error：失敗時一次，傳入{ err }，err為Error，其message為'invalid src: must be …'、'invalid format: must be …'(輸入無效)、'can not play'(建立、播放或暫停時拋錯)、'loaderror'(載入或解碼失敗、格式不支援)或'playerror'(瀏覽器不允許播放)，後三者之err.cause為原因，輸入無效者無cause屬性。除輸入無效者外，音源已停止並釋放，且發出前已再播放或停止者不發
 *
 * 監聽函數拋錯或所回傳之Promise被拒絕時，不影響其他監聽函數與播放，只於console輸出事件名稱與錯誤類型
 *
 * @returns {Object} 回傳事件觸發器物件，含方法play、pause、resume、stop、seek、getSeek、getState，以及eventemitter3之on、once、off、emit等方法，會發出事件refresh、end、error
 * @example
 *
 * let wh = new WHowler()
 *
 * wh.on('refresh', (s) => {
 *     console.log(s.prog, s.timeShow)
 *     // => 50 '00:01/00:02'
 * })
 * wh.on('end', () => {
 *     console.log('end')
 * })
 * wh.on('error', ({ err }) => {
 *     console.log(err.message, err.cause)
 *     // => loaderror Decoding audio data failed.
 * })
 *
 * wh.play('https://example.com/a.mp3')
 * wh.play('https://example.com/b.wav', 'wav') //停止前一個並改播此音源
 *
 * wh.seek(0.5)
 * wh.pause()
 * wh.resume()
 * wh.stop()
 *
 */
function WHowler() {

    //ses, 目前之工作階段, 一次播放為一個; 無音源時為null
    //  howl與timer為其howler與refresh計時器; tmSeek為呼叫seek後另發refresh之計時器; want為使用端是否要播放; loaded為是否載入完成; id為howler之聲音代號; on為howler是否播放中; busy為已要求播放或跳轉而howler尚未完成; at為尚未完成之跳轉秒數, seeking為已交給howler而尚未完成者, 皆無者為null
    let ses = null

    //tmFail, 建立howler時拋錯者延後發出error之計時器; 該次播放沒有工作階段可持有, 其後再播放或停止時由stop清除
    let tmFail = null

    //ev
    let ev = evem()

    //emit, 逐一呼叫監聽函數, 其一失敗不影響其餘與播放; 須給funError, 否則evEmit另發內容不同之error事件
    function emit(name, ...args) {
        evEmit(ev, name, args, {
            funError: (err) => {
                diag(`[w-howler] ${name} listener threw`, diag.brief(err), undefined, 'error')
            },
        })
    }

    function seek(r) {
        if (!Number.isFinite(r)) {
            return
        }
        let s = getSeek()
        if (s === null || s.tall === 0) {
            return
        }
        if (!ses.jump(Math.min(Math.max(r, 0), 1) * s.tall)) {
            return
        }
        clearTimeout(ses.tmSeek)
        ses.tmSeek = setTimeout(emitRefresh, 1) //延後發出, 避免於refresh監聽函數內呼叫seek時遞迴
    }
    ev.seek = seek

    function getSeek() {
        if (ses === null) {
            return null
        }
        try {
            let t = ses.at === null ? ses.howl.seek() : ses.at
            let tall = ses.howl.duration()
            if (isNumber(t) && isNumber(tall)) {
                t = toSec(t)
                tall = toSec(tall)
                if (t === 0 && ses.at === null && ses.on && !ses.howl.playing() && ses.howl.state() === 'loaded') {
                    t = tall //播畢: howler先歸零才送出end事件, 其間取時長; HTML5於跳轉後須重新緩衝時亦非播放中, 惟其狀態為loading
                }
                if (tall > 0) { //howler之秒數以經過時間推算, 播畢之事件送達前可大於時長
                    t = Math.min(t, tall)
                }
                return {
                    t,
                    tall,
                    r: tall > 0 ? t / tall : 0,
                }
            }
        }
        catch (e) {}
        return null
    }
    ev.getSeek = getSeek

    function getState() {
        if (ses === null) {
            return null
        }
        return ses.howl.state()
    }
    ev.getState = getState

    function pause() {
        if (ses === null) {
            return
        }
        ses.want = false
        ses.sync()
    }
    ev.pause = pause

    function resume() {
        if (ses === null) {
            return
        }
        ses.want = true
        ses.sync()
    }
    ev.resume = resume

    //stop, 工作階段之唯一收尾處(停止、換曲、播畢、失敗皆經此), 可重複呼叫
    function stop() {
        clearTimeout(tmFail)
        if (ses === null) {
            return
        }
        let { howl, timer, tmSeek } = ses
        ses = null
        clearInterval(timer)
        clearTimeout(tmSeek)
        unload(howl)
    }
    ev.stop = stop

    function play(src, format) {

        //src可為url或base64格式(可通過blob2b64取得)

        //format
        if (format === undefined || format === null) {
            format = 'mp3'
        }

        //check, 須先於stop, 輸入無效時不影響播放中之音源
        src = getStrs(src)
        if (src === null) {
            emitError('invalid src: must be a non-empty string or a non-empty array of non-empty strings')
            return
        }
        format = getStrs(format)
        if (format === null) {
            emitError('invalid format: must be a non-empty string or a non-empty array of non-empty strings')
            return
        }

        //stop
        stop()

        //one, 本次之工作階段, 其howl與timer於下方建立後填入
        let one = { want: true, on: false, at: null, seeking: null, nSeek: 0 }

        //seekHowl, 向howler跳轉至t秒並計其seek事件之數, howler拋錯者回傳false
        let seekHowl = (t) => {
            one.nSeek++
            try {
                //一併給聲音代號: howler之seek只收到一個引數時, 恰等於某聲音代號者視為查詢而不跳轉; 尚未播放過者沒有代號
                one.id === undefined ? one.howl.seek(t) : one.howl.seek(t, one.id)
                return true
            }
            catch (err) {
                one.nSeek--
                return false
            }
        }

        //seekAt, 起播之前套用暫停中所記之跳轉, howler拋錯者由原位置起播
        let seekAt = () => {
            if (one.at !== null) {
                seekHowl(one.at)
                one.at = null
            }
        }

        //sync, 使howler與want一致; 只用一個聲音(以id指定), 且於載入完成後才要求播放, 不使用howler之載入中佇列:
        //  howler於播放中、載入中或瀏覽器尚未允許出聲時再收到play者會另起一個聲音而疊播, 連線失敗改以HTML5重新載入時則丟棄先前之play
        one.sync = () => {
            if (!one.loaded || one.busy || one.want === one.on) {
                return
            }
            try {
                if (!one.want) {
                    one.on = false
                    one.howl.pause(one.id)
                }
                else if (one.id === undefined) {
                    one.busy = true
                    seekAt()
                    one.id = one.howl.play()
                }
                else if (!one.howl.playing(one.id)) { //仍為播放中者, 先前之pause尚在howler之佇列, 待其pause事件
                    one.busy = true
                    seekAt()
                    one.howl.play(one.id)
                }
            }
            catch (err) {
                finish('error', { err: genErr('can not play', err) })
            }
        }

        //jump, 跳轉至t秒, howler拋錯者回傳false
        //  前一動作尚未完成者只記下, 待其完成時由onHowl套用: howler以HTML5播放時, 播放未實際開始前之跳轉會遺失, 播放中之跳轉則另於稍後再播放, 其間暫停者會被蓋過
        //  暫停中者只記下, 待續播時由sync套用: 瀏覽器之audio元素於前一次跳轉完成前連續跳轉者, 可能一直停在跳轉中而不能播放
        one.jump = (t) => {
            one.at = t
            if (one.busy || !one.on) {
                return true
            }
            one.busy = true
            one.seeking = t
            if (seekHowl(t)) {
                return true
            }
            one.busy = false
            one.seeking = null
            one.at = null
            return false
        }

        //onHowl, howler已完成所要求之播放或跳轉
        let onHowl = () => {
            if (ses !== one) {
                return
            }
            one.busy = false
            one.on = true
            one.sync()
            if (ses === one && one.at !== null) { //須於sync之後: 使用端已暫停者先暫停才跳轉
                one.jump(one.at)
            }
        }

        //finish, howler之事件為非同步, 送達時本次可能已收尾, 此時不發事件亦不影響目前之工作階段
        //  已收尾者再卸載一次: 載入中卸載後若連線失敗, howler會改以HTML5重新載入該音源
        let finish = (name, ...args) => {
            if (ses !== one) {
                unload(one.howl)
                return
            }
            stop()
            emit(name, ...args)
        }

        //play, 監聽函數須於建構時給予, howler於建構途中即可能發出loaderror(如格式不支援)
        try {
            one.howl = new Howl({
                src,
                format,
                onload: () => {
                    if (ses !== one) {
                        unload(one.howl)
                        return
                    }
                    one.loaded = true
                    one.sync()
                },
                onplay: onHowl,
                onpause: () => {
                    //howler之事件未必依發出之先後送達, 續播之後才收到先前之pause者不可據以認定已暫停; 只供先前之pause尚在howler之佇列時又續播者於此起播
                    if (ses === one) {
                        one.sync()
                    }
                },
                onseek: () => {
                    one.nSeek--
                    if (ses !== one || one.seeking === null || one.nSeek > 0) {
                        return //起播之前之跳轉已即時完成, 其事件可遲至其後播放中之跳轉完成之前才送達, 故以數目辨認
                    }
                    if (one.want && one.at === one.seeking) {
                        one.at = null //已跳至, 其間未另行跳轉或暫停
                    }
                    one.seeking = null
                    onHowl()
                },
                onloaderror: (id, cause) => {
                    finish('error', { err: genErr('loaderror', cause) })
                },
                onplayerror: (id, cause) => {
                    finish('error', { err: genErr('playerror', cause) })
                },
                onend: () => {
                    finish('end')
                },
            })
            ses = one
        }
        catch (err) {
            stop()
            tmFail = emitError('can not play', err)
            return
        }

        //refresh
        one.timer = setInterval(emitRefresh, 50)

    }
    ev.play = play

    //emitError, 延後發出, 使呼叫play後才註冊之監聽函數亦能收到; 回傳其計時器
    function emitError(msg, cause) {
        return setTimeout(() => {
            emit('error', { err: genErr(msg, cause) })
        }, 1)
    }

    function emitRefresh() {
        let s = getSeek()
        if (s === null) {
            return
        }
        let prog = s.r * 100
        let timeNow = fmtTime(s.t)
        let timeEnd = fmtTime(s.tall)
        let timeShow = `${timeNow}/${timeEnd}`
        emit('refresh', { prog, timeNow, timeEnd, timeShow })
    }

    return ev
}


export default WHowler
