import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { instances, resetFake, loadWHowler, tick } from './tools/fakeHowl.mjs'


//規則帳本R1~R4, R6: 一次播放為一個工作階段, 唯一收尾處, 只有目前者可發事件, 失敗之收尾, 輸入無效不停止播放中之音源
//時間由假時鐘推進, 不等待真時間
describe('unit-session', function() {

    let WHowler
    let wh
    let ls //已收事件[名稱, ...引數]

    before(async function() {
        WHowler = await loadWHowler()
    })

    beforeEach(function() {
        mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
        resetFake()
        ls = []
        wh = new WHowler()
        for (let k of ['refresh', 'end', 'error']) {
            wh.on(k, (...args) => ls.push([k, ...args]))
        }
    })

    afterEach(function() {
        mock.timers.reset()
    })

    let names = () => ls.map((v) => v[0])
    let count = (k) => names().filter((v) => v === k).length
    let errs = () => ls.filter((v) => v[0] === 'error').map((v) => v[1].err)

    //playLoaded, 播放並完成載入, 回傳替身
    let playLoaded = (tall = 100, ...args) => {
        wh.play(...(args.length > 0 ? args : ['a.mp3']))
        let h = instances.at(-1)
        h.loaded(tall)
        tick(5)
        return h
    }

    //assertIdle, 無音源時之狀態: getState與getSeek為null, 操作皆不動作不拋錯, 不再發refresh
    let assertIdle = (h) => {
        assert.equal(wh.getState(), null)
        assert.equal(wh.getSeek(), null)
        let nCall = h.calls.length
        let nEvent = ls.length
        wh.seek(0.5)
        wh.pause()
        wh.resume()
        wh.stop()
        tick(1000)
        assert.equal(h.calls.length, nCall)
        assert.equal(ls.length, nEvent)
    }


    describe('正常播放', function() {

        it('以src與格式建立並播放一次, 未給格式為mp3', function() {
            wh.play('a.mp3')
            wh.play('b.wav', 'wav')
            assert.equal(instances.length, 2)
            assert.equal(instances[0].opt.src, 'a.mp3')
            assert.equal(instances[0].opt.format, 'mp3')
            assert.equal(instances[1].opt.src, 'b.wav')
            assert.equal(instances[1].opt.format, 'wav')
            assert.deepEqual(instances[1].calls, [], '載入完成前不要求播放')
            instances[1].loaded(10)
            tick(5)
            assert.deepEqual(instances[1].calls, [['play']])
        })

        it('refresh每50毫秒一次, 播畢時end一次且無傳入值, 其後不再有事件', function() {
            let h = playLoaded(100)
            ls.length = 0
            tick(500)
            assert.deepEqual(names(), Array(10).fill('refresh'))
            h.fire('end', 1001)
            tick(5)
            assert.equal(ls.length, 11)
            assert.deepEqual(ls[10], ['end'])
            assert.equal(h.count('unload'), 1)
            assertIdle(h)
        })

        it('呼叫play後未滿50毫秒不發refresh', function() {
            wh.play('a.mp3')
            tick(49)
            assert.equal(count('refresh'), 0)
            tick(5)
            assert.equal(count('refresh'), 1)
        })

        it('getState回傳howler之狀態', function() {
            wh.play('a.mp3')
            assert.equal(wh.getState(), 'loading')
            instances[0].loaded(10)
            assert.equal(wh.getState(), 'loaded')
        })

        it('pause與resume轉給howler, 暫停時refresh照發', function() {
            let h = playLoaded(100)
            wh.pause()
            ls.length = 0
            tick(100)
            assert.equal(count('refresh'), 2)
            wh.resume()
            assert.deepEqual(h.calls, [['play'], ['pause', 1001], ['play', 1001]], '以代號指定同一個聲音')
            assert.equal(h.count('unload'), 0)
        })

        it('未播放前各方法不動作不拋錯, 不建立howler', function() {
            assertIdle({ calls: [] })
            assert.equal(instances.length, 0)
        })

    })


    describe('暫停與續播', function() {

        it('播放中續播不另起聲音', function() {
            let h = playLoaded(100)
            wh.resume()
            wh.resume()
            tick(100)
            assert.deepEqual(h.calls, [['play']])
            assert.equal(h.nSound, 1)
        })

        it('重複暫停只轉一次', function() {
            let h = playLoaded(100)
            wh.pause()
            wh.pause()
            tick(5)
            wh.pause()
            assert.deepEqual(h.calls, [['play'], ['pause', 1001]])
        })

        it('載入中續播者, 載入完成後只播放一次', function() {
            wh.play('a.mp3')
            wh.resume()
            wh.resume()
            let h = instances[0]
            tick(20)
            assert.deepEqual(h.calls, [], '載入中不要求播放')
            h.loaded(100)
            tick(5)
            assert.deepEqual(h.calls, [['play']])
        })

        it('載入中暫停者, 載入完成後不播放, 續播後才播放', function() {
            wh.play('a.mp3')
            wh.pause()
            let h = instances[0]
            h.loaded(100)
            tick(100)
            assert.deepEqual(h.calls, [])
            assert.equal(wh.getState(), 'loaded')
            wh.resume()
            tick(5)
            assert.deepEqual(h.calls, [['play']])
        })

        it('載入中暫停再續播者, 載入完成後播放一次', function() {
            wh.play('a.mp3')
            wh.pause()
            wh.resume()
            let h = instances[0]
            h.loaded(100)
            tick(5)
            assert.deepEqual(h.calls, [['play']])
        })

        //lockPlay, 載入完成而瀏覽器尚未允許出聲
        let lockPlay = () => {
            resetFake({ lock: true })
            return playLoaded(100)
        }

        it('瀏覽器尚未允許出聲時續播或先暫停再續播, 允許後只播放一次', function() {
            let h = lockPlay()
            wh.resume()
            wh.pause()
            wh.resume()
            tick(5)
            assert.deepEqual(h.calls, [['play']])
            h.unlock()
            tick(5)
            assert.deepEqual(h.calls, [['play']])
            assert.equal(h.playing(), true)
        })

        it('瀏覽器尚未允許出聲時暫停者, 允許後隨即暫停, 續播仍為同一個聲音', function() {
            let h = lockPlay()
            wh.pause()
            h.unlock()
            tick(5)
            assert.deepEqual(h.calls, [['play'], ['pause', 1001]])
            assert.equal(h.playing(), false)
            wh.resume()
            tick(5)
            assert.deepEqual(h.calls, [['play'], ['pause', 1001], ['play', 1001]])
            assert.equal(h.nSound, 1)
        })

        it('暫停後音訊被瀏覽器中斷時重複續播, 恢復後只起播一次', function() {
            for (let late of [false, true]) { //late為暫停之事件是否晚於續播送達
                let h = playLoaded(100)
                wh.pause()
                late || tick(5)
                resetFake({ lock: true })
                wh.resume()
                wh.resume()
                tick(5)
                assert.deepEqual(h.calls, [['play'], ['pause', 1001], ['play', 1001]])
                h.unlock()
                tick(5)
                assert.deepEqual(h.calls, [['play'], ['pause', 1001], ['play', 1001]])
                assert.equal(h.playing(), true)
            }
        })

        it('暫停尚在howler之佇列時續播, 待其暫停後再播放', function() {
            let h = playLoaded(100)
            resetFake({ lock: true })
            wh.pause()
            wh.resume()
            assert.deepEqual(h.calls, [['play'], ['pause', 1001]])
            h.unlock()
            tick(5)
            assert.deepEqual(h.calls, [['play'], ['pause', 1001], ['play', 1001]])
            assert.equal(h.playing(), true)
        })

        it('暫停後隨即續播(暫停之事件尚未送達), 只各轉一次而為播放中', function() {
            let h = playLoaded(100)
            wh.pause()
            wh.resume()
            tick(20)
            assert.deepEqual(h.calls, [['play'], ['pause', 1001], ['play', 1001]])
            assert.equal(h.playing(), true)
            wh.pause()
            assert.equal(h.playing(), false)
        })

        it('停止後遲到之load、play、pause不使howler再播放', function() {
            for (let k of ['load', 'play', 'pause']) {
                wh.play('a.mp3')
                let h = instances.at(-1)
                h.loaded(100)
                tick(5)
                let n = h.count('play') + h.count('pause')
                h.fire(k, 1001)
                wh.stop()
                tick(20)
                assert.equal(h.count('play') + h.count('pause'), n, k)
            }
        })

    })


    describe('停止', function() {

        it('停止後即無音源, 不發end', function() {
            let h = playLoaded(100)
            wh.stop()
            assert.equal(h.count('unload'), 1)
            assertIdle(h)
            assert.equal(count('end'), 0)
        })

        it('載入中停止立即卸載, 其後遲到之loaderror不發error', function() {
            wh.play('a.mp3')
            let h = instances[0]
            wh.stop()
            assert.equal(h.count('unload'), 1)
            h.fire('loaderror', null, 'Decoding audio data failed.')
            tick(100)
            assert.deepEqual(ls, [])
            assert.equal(wh.getState(), null)
        })

        it('載入中停止而howler其後重新載入完成者, 再卸載一次', function() {
            wh.play('a.mp3')
            let h = instances[0]
            wh.stop()
            h.loaded(10)
            tick(5)
            assert.equal(h.count('unload'), 2)
            assert.equal(h.state(), 'unloaded')
        })

        it('重新載入失敗者亦再卸載一次', function() {
            wh.play('a.mp3')
            let h = instances[0]
            wh.stop()
            h.st = 'loading'
            h.fire('loaderror', 1001, 4)
            tick(5)
            assert.equal(h.count('unload'), 2)
            assert.equal(h.state(), 'unloaded')
        })

        it('播放中之音源載入完成時不卸載', function() {
            let h = playLoaded(100)
            assert.equal(h.count('unload'), 0)
            assert.equal(wh.getState(), 'loaded')
        })

        it('卸載拋錯時不外拋, 仍為無音源且計時器已清除', function() {
            let h = playLoaded(100)
            resetFake({ errUnload: new Error('x') })
            wh.stop()
            assertIdle(h)
        })

        it('於refresh監聽函數內停止, 其後不再有事件', function() {
            let h = playLoaded(100)
            wh.once('refresh', () => wh.stop())
            ls.length = 0
            tick(1000)
            assert.equal(count('refresh'), 1)
            assertIdle(h)
        })

        it('呼叫seek後隨即停止, 不發refresh', function() {
            playLoaded(100)
            ls.length = 0
            wh.seek(0.5)
            wh.stop()
            tick(1000)
            assert.deepEqual(ls, [])
        })

    })


    describe('換曲', function() {

        it('換曲時卸載前一首, 連播多首仍只每50毫秒一次refresh', function() {
            playLoaded(100)
            playLoaded(100)
            playLoaded(100)
            assert.equal(instances[0].count('unload'), 1)
            assert.equal(instances[1].count('unload'), 1)
            assert.equal(instances[2].count('unload'), 0)
            ls.length = 0
            tick(500)
            assert.equal(count('refresh'), 10)
        })

        for (let k of ['loaderror', 'playerror', 'end']) {
            it(`前一首之遲到事件${k}不影響後一首, 也不發事件`, function() {
                wh.play('a.mp3')
                wh.play('b.mp3')
                let [h1, h2] = instances
                h2.loaded(100)
                tick(5)
                ls.length = 0
                h1.fire(k, 1001, 'late')
                tick(60)
                assert.equal(count('error'), 0)
                assert.equal(count('end'), 0)
                assert.equal(count('refresh'), 1)
                assert.equal(h2.count('unload'), 0)
                assert.equal(wh.getState(), 'loaded')
            })
        }

        it('播畢之事件尚未送達時換曲, 不發前一首之end', function() {
            let h1 = playLoaded(100)
            h1.fire('end', 1001)
            wh.play('b.mp3')
            tick(20)
            assert.equal(count('end'), 0)
            assert.equal(wh.getState(), 'loading')
        })

        it('於end監聽函數內播放下一首, 下一首不受影響', function() {
            let h1 = playLoaded(100)
            wh.once('end', () => wh.play('b.mp3'))
            h1.fire('end', 1001)
            tick(5)
            assert.equal(instances.length, 2)
            assert.equal(h1.count('unload'), 1)
            assert.equal(instances[1].count('unload'), 0)
            assert.equal(wh.getState(), 'loading')
        })

        //呼叫seek後1毫秒內換到下一首之各種方式
        let kpNext = {
            '直接換曲': () => wh.play('b.mp3'),
            '停止後換曲': () => {
                wh.stop()
                wh.play('b.mp3')
            },
            '播畢而於end監聽函數內換曲': (h) => {
                wh.once('end', () => wh.play('b.mp3'))
                h.fire('end', 1001)
            },
            '失敗而於error監聽函數內換曲': (h) => {
                wh.once('error', () => wh.play('b.mp3'))
                h.fire('playerror', 1001, 'why')
            },
        }
        for (let nm in kpNext) {
            it(`呼叫seek後隨即${nm}, 前一首之seek不使後一首提早發refresh`, function() {
                let h = playLoaded(100)
                ls.length = 0
                wh.seek(0.5)
                kpNext[nm](h)
                tick(40)
                assert.equal(instances.length, 2)
                assert.equal(wh.getState(), 'loading')
                assert.equal(count('refresh'), 0)
                tick(20)
                assert.equal(count('refresh'), 1)
            })
        }

        it('兩個實例互不影響', function() {
            let h = playLoaded(100)
            let wh2 = new WHowler()
            wh2.play('b.mp3')
            wh2.stop()
            assert.equal(h.count('unload'), 0)
            assert.equal(wh.getState(), 'loaded')
        })

    })


    describe('失敗', function() {

        for (let k of ['loaderror', 'playerror']) {
            it(`${k}發error一次, err為Error且cause為howler所給之原因, 並釋放音源`, function() {
                wh.play('a.mp3')
                let h = instances[0]
                h.fire(k, 1001, 'why')
                tick(5)
                assert.deepEqual(names(), ['error'])
                assert.deepEqual(Object.keys(ls[0][1]), ['err'])
                let [err] = errs()
                assert.ok(err instanceof Error)
                assert.equal(err.message, k)
                assert.equal(err.cause, 'why')
                assert.equal(h.count('unload'), 1)
                assertIdle(h)
            })
        }

        it('建構途中即發出之loaderror(如格式不支援)亦發error並釋放音源', function() {
            resetFake({ failInNew: 'No codec support for selected audio sources.' })
            wh.play('a.xyz', 'xyz')
            tick(5)
            assert.deepEqual(names(), ['error'])
            let [err] = errs()
            assert.equal(err.message, 'loaderror')
            assert.equal(err.cause, 'No codec support for selected audio sources.')
            assertIdle(instances[0])
        })

        it('建構拋錯時發error並回到無音源, 前一首已停止', function() {
            let h = playLoaded(100)
            let e = new Error('x')
            resetFake({ errNew: e })
            ls.length = 0
            wh.play('b.mp3')
            assert.equal(h.count('unload'), 1)
            assert.equal(wh.getState(), null)
            tick(1000)
            assert.deepEqual(names(), ['error'])
            assert.equal(errs()[0].message, 'can not play')
            assert.ok(errs()[0].cause === e)
        })

        //playBad, 播放而建構拋錯, 其後之替身恢復正常; 回傳所拋之錯誤
        let playBad = (msg = 'x') => {
            let e = new Error(msg)
            resetFake({ errNew: e })
            wh.play('bad.mp3')
            resetFake()
            return e
        }

        it('建構拋錯後, 於其error發出前播放另一音源者, 不於新音源期間發出該error, 新音源照常播放', function() {
            playBad()
            wh.play('b.mp3')
            assert.equal(instances.length, 1)
            instances[0].loaded(100)
            tick(40)
            assert.deepEqual(ls, [])
            assert.equal(wh.getState(), 'loaded')
            assert.deepEqual(instances[0].calls, [['play']])
        })

        it('建構拋錯後, 於其error發出前停止者, 不發該error', function() {
            playBad()
            wh.stop()
            tick(100)
            assert.deepEqual(ls, [])
        })

        it('連續兩次播放皆於建構拋錯者, 只發後一次之error', function() {
            playBad('1')
            let e = playBad('2')
            tick(100)
            assert.deepEqual(names(), ['error'])
            assert.equal(errs()[0].message, 'can not play')
            assert.ok(errs()[0].cause === e)
        })

        it('建構拋錯後, 其後只有無效輸入之play與pause、resume、seek者, 該error照發', function() {
            let e = playBad()
            wh.play('')
            wh.pause()
            wh.resume()
            wh.seek(0.5)
            tick(100)
            assert.deepEqual(errs().map((err) => err.message.slice(0, 12)), ['can not play', 'invalid src:'])
            assert.ok(errs()[0].cause === e)
        })

        it('建構拋錯之error於呼叫play後才註冊者亦收得到', function() {
            wh = new WHowler()
            let e = playBad()
            wh.on('error', (m) => ls.push(['error', m]))
            assert.deepEqual(ls, [])
            tick(5)
            assert.equal(errs().length, 1)
            assert.ok(errs()[0].cause === e)
        })

        for (let [cause, has] of [[4, true], [0, true], ['', true], [null, true], [undefined, false]]) {
            it(`howler所給之原因為${JSON.stringify(cause)}時, err${has ? '之cause即為該值' : '無cause屬性'}`, function() {
                wh.play('a.mp3')
                instances[0].fire('loaderror', 1001, cause)
                tick(5)
                let [err] = errs()
                assert.equal(err.message, 'loaderror')
                assert.equal(Object.hasOwn(err, 'cause'), has)
                assert.ok(err.cause === cause)
            })
        }

        it('播放拋錯時發error並卸載新建者, 不留計時器', function() {
            let e = new Error('x')
            resetFake({ errPlay: e })
            wh.play('a.mp3')
            let h = instances[0]
            h.loaded(100)
            tick(5)
            assert.equal(h.count('unload'), 1)
            assert.equal(wh.getState(), null)
            tick(1000)
            assert.deepEqual(names(), ['error'])
            assert.ok(errs()[0] instanceof Error)
            assert.equal(errs()[0].message, 'can not play')
            assert.ok(errs()[0].cause === e)
        })

        it('失敗後可再播放', function() {
            resetFake({ errPlay: new Error('x') })
            wh.play('a.mp3')
            instances[0].loaded(100)
            tick(5)
            assert.equal(wh.getState(), null)
            resetFake()
            ls.length = 0
            playLoaded(100)
            assert.equal(wh.getState(), 'loaded')
            tick(100)
            assert.equal(count('refresh'), 2)
        })

        for (let k of ['pause', 'play']) {
            it(`howler之${k}拋錯時不外拋, 發error一次並釋放音源`, function() {
                let h = playLoaded(100)
                ls.length = 0
                let e = new Error('x')
                h[k] = () => {
                    throw e
                }
                wh.pause()
                wh.resume()
                tick(200)
                assert.deepEqual(names().filter((v) => v !== 'refresh'), ['error'])
                assert.equal(errs()[0].message, 'can not play')
                assert.ok(errs()[0].cause === e)
                assert.equal(h.count('unload'), 1)
                assertIdle(h)
            })
        }

    })


    describe('play之輸入', function() {

        let bads = [undefined, null, '', 123, true, {}, [], [''], ['a.mp3', null], [undefined], Array(1), () => {}]

        for (let v of bads) {
            let c = Array.isArray(v) ? `陣列(長度${v.length}, 首項${typeof v[0]})` : `${typeof v} ${String(v).slice(0, 8)}`

            it(`src無效(${c})時發error, 不停止播放中之音源`, function() {
                let h = playLoaded(100)
                ls.length = 0
                wh.play(v)
                tick(10)
                assert.deepEqual(names(), ['error'])
                assert.ok(errs()[0] instanceof Error)
                assert.equal(errs()[0].message, 'invalid src: must be a non-empty string or a non-empty array of non-empty strings')
                assert.equal(instances.length, 1)
                assert.equal(h.count('unload'), 0)
                assert.equal(wh.getState(), 'loaded')
            })

            if (v !== undefined && v !== null) {
                it(`format無效(${c})時發error, 不停止播放中之音源`, function() {
                    let h = playLoaded(100)
                    ls.length = 0
                    wh.play('b.mp3', v)
                    tick(10)
                    assert.deepEqual(names(), ['error'])
                    assert.ok(errs()[0] instanceof Error)
                    assert.equal(errs()[0].message, 'invalid format: must be a non-empty string or a non-empty array of non-empty strings')
                    assert.equal(instances.length, 1)
                    assert.equal(h.count('unload'), 0)
                })
            }
        }

        it('format為null或undefined時為mp3', function() {
            wh.play('a.mp3', null)
            wh.play('a.mp3', undefined)
            assert.equal(instances[0].opt.format, 'mp3')
            assert.equal(instances[1].opt.format, 'mp3')
        })

        it('src與format可為非空字串陣列, 原樣交給howler', function() {
            wh.play(['a.webm', 'a.mp3'], ['webm', 'mp3'])
            assert.deepEqual(instances[0].opt.src, ['a.webm', 'a.mp3'])
            assert.deepEqual(instances[0].opt.format, ['webm', 'mp3'])
        })

        it('src與format可為只有一項之陣列', function() {
            wh.play(['a.wav'], ['wav'])
            tick(5)
            assert.deepEqual(errs(), [])
            assert.deepEqual([instances[0].opt.src, instances[0].opt.format], [['a.wav'], ['wav']])
        })

        it('輸入無效之error於呼叫play後才註冊者亦收得到', function() {
            let wh2 = new WHowler()
            let n = 0
            wh2.play('')
            wh2.on('error', () => n++)
            tick(5)
            assert.equal(n, 1)
        })

        it('輸入無效之err無cause屬性', function() {
            wh.play('')
            wh.play('a.mp3', '')
            tick(5)
            assert.equal(errs().length, 2)
            assert.deepEqual(errs().map((err) => 'cause' in err), [false, false])
        })

        it('輸入無效之error不因其後之播放或停止而取消', function() {
            wh.play('')
            wh.play('b.mp3')
            tick(5)
            assert.deepEqual(names(), ['error'])
            wh.play('')
            wh.stop()
            tick(5)
            assert.deepEqual(names(), ['error', 'error'])
        })

        //watchArr, 包裝陣列以記錄所讀取之索引
        let watchArr = (arr) => {
            let ks = []
            let p = new Proxy(arr, {
                get(o, k) {
                    if (typeof k === 'string' && /^\d+$/.test(k)) {
                        ks.push(Number(k))
                    }
                    return o[k]
                },
            })
            return { p, ks }
        }

        //檢查須由首項起, 遇無效即停; 以所讀取之索引驗
        for (let [nm, set, ns] of [
            ['第1項即無效', (arr) => arr.fill('a', 1), [0]],
            ['只有第1項有值而其餘為空洞', (arr) => arr.fill('a', 0, 1), [0, 1]],
            ['第3項無效', (arr) => arr.fill('a').fill('', 2, 3), [0, 1, 2]],
        ]) {
            for (let k of ['src', 'format']) {
                it(`${k}為陣列而${nm}者, 檢查至該項即停並發error`, function() {
                    let { p, ks } = watchArr(set(Array(1000)))
                    k === 'src' ? wh.play(p) : wh.play('a.mp3', p)
                    assert.deepEqual(ks, ns)
                    tick(5)
                    assert.deepEqual(errs().map((err) => err.message.split(':')[0]), [`invalid ${k}`])
                    assert.equal(instances.length, 0)
                })
            }
        }

        it('src與format為陣列者各項只讀一次, 交給howler者為副本, 其後改動原陣列不影響播放', function() {
            let src = watchArr(['a.webm', 'a.mp3'])
            let format = watchArr(['webm', 'mp3'])
            wh.play(src.p, format.p)
            assert.deepEqual([src.ks, format.ks], [[0, 1], [0, 1]])
            src.p[0] = 'x.webm'
            format.p.length = 0
            assert.deepEqual(instances[0].opt.src, ['a.webm', 'a.mp3'])
            assert.deepEqual(instances[0].opt.format, ['webm', 'mp3'])
        })

    })

})
