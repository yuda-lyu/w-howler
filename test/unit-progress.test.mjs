import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { instances, resetFake, loadWHowler, tick } from './tools/fakeHowl.mjs'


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

        it('載入中即暫停而尚未播放過者, 載入後仍可跳轉', function() {
            wh.play('http://x/a.mp3')
            let h1 = instances.at(-1)
            wh.pause()
            h1.loaded(200)
            assert.equal(h1.count('play'), 0)
            wh.seek(0.5)
            assert.deepEqual(h1.calls.at(-1), ['seek', 100])
            assert.equal(wh.getSeek().t, 100)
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
            assert.deepEqual(h.calls, [['seek', 20, 1001], ['seek', 40, 1001], ['seek', 150, 1001]], '每次皆轉給howler')
            tick(20)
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
