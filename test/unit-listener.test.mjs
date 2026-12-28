import assert from 'node:assert/strict'
import { instances, resetFake, loadWHowler } from './tools/fakeHowl.mjs'


//規則帳本R7: 三種事件之送出, 一個監聽函數失敗(同步拋錯或所回傳之Promise被拒絕)不影響其他監聽函數與播放, 亦不成為未捕捉之例外
//本檔用真計時器: 未處理之拒絕須由事件迴圈自行判定
describe('unit-listener', function() {

    let WHowler
    let wh
    let logs //console.error之輸出
    let uncaughts //未捕捉之例外與未處理之拒絕
    let olds
    let ce = console.error

    before(async function() {
        WHowler = await loadWHowler()
    })

    let onUncaught = (err) => uncaughts.push(err)

    beforeEach(function() {
        resetFake()
        logs = []
        uncaughts = []
        console.error = (...args) => logs.push(args)
        olds = {}
        for (let k of ['uncaughtException', 'unhandledRejection']) {
            olds[k] = process.listeners(k)
            process.removeAllListeners(k)
            process.on(k, onUncaught)
        }
        wh = new WHowler()
    })

    afterEach(function() {
        wh.stop()
        console.error = ce
        for (let k in olds) {
            process.removeAllListeners(k)
            for (let f of olds[k]) {
                process.on(k, f)
            }
        }
    })

    //settle, 使已排入之計時器與未處理拒絕之判定皆已發生
    let settle = async () => {
        for (let i = 0; i < 3; i++) {
            await new Promise((resolve) => setTimeout(resolve, 2))
            await new Promise((resolve) => setImmediate(resolve))
        }
    }

    //waitEvent, 等待事件name送出一次
    let waitEvent = (name) => new Promise((resolve) => wh.once(name, resolve))

    //kpFire, 使各事件發生一次
    let kpFire = {
        refresh: () => {
            wh.play('a.mp3')
            instances[0].tall = 10
            wh.seek(0.5)
        },
        end: () => {
            wh.play('a.mp3')
            instances[0].fire('end', 1001)
        },
        error: () => {
            wh.play('a.mp3')
            instances[0].fire('loaderror', null, 'why')
        },
    }

    for (let name of Object.keys(kpFire)) {

        it(`${name}: 同步拋錯者之後之監聽函數仍被呼叫, 不外拋, 只輸出固定字樣與錯誤類型`, async function() {
            let n = 0
            wh.once(name, () => {
                throw new TypeError('secret-1')
            })
            wh.once(name, () => n++)
            let p = waitEvent(name)
            kpFire[name]()
            await p
            wh.stop()
            await settle()
            assert.equal(n, 1)
            assert.deepEqual(uncaughts, [])
            assert.deepEqual(logs, [[`[w-howler] ${name} listener threw`, { errType: 'TypeError' }]])
        })

        it(`${name}: async監聽函數之拒絕不成為未處理之拒絕, 只輸出固定字樣與錯誤類型`, async function() {
            let n = 0
            wh.once(name, async () => {
                throw new RangeError('secret-2')
            })
            wh.once(name, () => n++)
            let p = waitEvent(name)
            kpFire[name]()
            await p
            wh.stop()
            await settle()
            assert.equal(n, 1)
            assert.deepEqual(uncaughts, [])
            assert.deepEqual(logs, [[`[w-howler] ${name} listener threw`, { errType: 'RangeError' }]])
        })

        it(`${name}: 沒有監聽函數時不拋錯`, async function() {
            kpFire[name]()
            await settle()
            wh.stop()
            assert.deepEqual(uncaughts, [])
            assert.deepEqual(logs, [])
        })

        it(`${name}: 只有一個監聽函數且其拋錯時不外拋`, async function() {
            wh.on(name, () => {
                wh.removeAllListeners(name)
                throw new Error('x')
            })
            kpFire[name]()
            await settle()
            wh.stop()
            assert.deepEqual(uncaughts, [])
            assert.equal(logs.length, 1)
        })

    }

    it('拋出值非Error時輸出其型別', async function() {
        wh.once('end', () => {
            throw 'secret-3' // eslint-disable-line no-throw-literal
        })
        kpFire.end()
        await settle()
        assert.deepEqual(logs, [['[w-howler] end listener threw', { errType: 'string' }]])
    })

    it('監聽函數拋錯後播放不受影響, refresh照發', async function() {
        let n = 0
        wh.on('refresh', () => {
            n++
            throw new Error('x')
        })
        wh.play('a.mp3')
        instances[0].tall = 10
        await new Promise((resolve) => {
            let t = setInterval(() => {
                if (n >= 3) {
                    clearInterval(t)
                    resolve()
                }
            }, 5)
        })
        assert.equal(wh.getState(), 'loading')
        assert.equal(instances[0].count('unload'), 0)
        assert.deepEqual(uncaughts, [])
    })

    it('依註冊次序呼叫, once者只一次, context沿用註冊時所給, 傳入值相同', function(done) {
        let ctx = { name: 'ctx' }
        let rs = []
        wh.on('error', function(m) {
            rs.push(['on', this === wh, m])
        })
        wh.once('error', function(m) {
            rs.push(['once', this === ctx, m])
        }, ctx)
        wh.on('error', (m) => {
            rs.push(['last', wh.listenerCount('error'), m])
            if (rs.length === 3) {
                wh.play('')
                return
            }
            try {
                assert.deepEqual(rs.map((v) => v.slice(0, 2)), [['on', true], ['once', true], ['last', 2], ['on', true], ['last', 2]])
                assert.ok(rs[0][2] === rs[1][2] && rs[0][2] === rs[2][2])
                done()
            }
            catch (err) {
                done(err)
            }
        })
        wh.play('')
    })

    it('同一函數兼以on與once註冊者, 首次呼叫兩次, 其後一次', async function() {
        let n = 0
        let f = () => n++
        wh.on('end', f)
        wh.once('end', f)
        kpFire.end()
        await settle()
        assert.equal(n, 2)
        wh.play('a.mp3')
        instances.at(-1).fire('end', 1001)
        await settle()
        assert.equal(n, 3)
    })

    it('派發中移除之監聽函數本次仍被呼叫, 派發中新增者本次不被呼叫', async function() {
        let rs = []
        let f2 = () => rs.push('f2')
        wh.on('end', () => {
            rs.push('f1')
            wh.off('end', f2)
            wh.on('end', () => rs.push('f3'))
        })
        wh.on('end', f2)
        kpFire.end()
        await settle()
        assert.deepEqual(rs, ['f1', 'f2'])
    })

})
