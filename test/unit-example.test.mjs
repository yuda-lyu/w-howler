/* global wh1, wh2 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { openExample, genMp3, genWav } from './tools/browserPage.mjs'


//規則帳本R9: 公開之示範(web.html與README)與程式相符: 兩處之示範相同, 選檔者依副檔名給格式, 失敗時顯示err.message, 停止、播畢、失敗後不留計時器
describe('unit-example', function() {

    let read = (fn) => fs.readFileSync(fileURLToPath(new URL(`../${fn}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')
    let web = read('web.html')
    let readme = read('README.md')

    //pickCode, 取README之標題title後第1個程式碼區塊
    let pickCode = (title) => {
        let i = readme.indexOf(`${title}\n`)
        assert.ok(i >= 0, `README須有${title}`)
        return readme.slice(i).match(/\n```alias\n([\s\S]*?)\n```/)[1]
    }

    //pickBody, 取body區塊, 去除其共同縮排與各行尾端空白
    let pickBody = (s) => {
        let [, ind, body] = s.match(/^( *)(<body[\s\S]*<\/body>)/m)
        return body.split('\n').map((l, i) => (i > 0 && l.startsWith(ind) ? l.slice(ind.length) : l).trimEnd())
    }

    it('README之示範與web.html之body相同', function() {
        let b = pickBody(web)
        assert.ok(b.length > 50, '前提: 確有取得內容')
        assert.deepEqual(pickBody(pickCode('#### Example for audio play:')), b)
    })


    describe('於真瀏覽器執行', function() {

        let bw = null
        let page = null
        let errs
        let outs

        before(async function() {
            bw = await openExample()
        })

        after(async function() {
            if (bw !== null) {
                await bw.close()
            }
        })

        afterEach(async function() {
            await page.close()
            assert.deepEqual({ errs, outs }, { errs: [], outs: [] }, '不得有未捕捉之例外與對外之請求')
        })

        let open = async (html) => {
            ({ page, errs, outs } = await bw.newPage(html))
        }

        //pick, 於第i個選檔欄選取檔案
        let pick = (i, name, buffer) => page.locator('input[type=file]').nth(i - 1).setInputFiles({ name, mimeType: '', buffer })

        let get = (i) => page.evaluate((i) => ({ msg: document.querySelector(`#msg${i}`).textContent, live: window.live(), opts: window.opts }), i)

        //waitStop, 等待第i個示範停止(播畢或失敗), 回傳停止當下之狀態
        let waitStop = async (i) => {
            await page.waitForFunction((i) => (i === 1 ? wh1 : wh2) === null, i, { timeout: 20000 })
            return get(i)
        }

        //i為第幾個示範, tms為其播放中之計時器
        for (let [i, tms] of [[1, [1000]], [2, [1000, 6000, 9000, 12000]]]) {

            for (let [name, format, buffer] of [
                ['a.mp3', 'mp3', genMp3(300)],
                ['a.wav', 'wav', genWav(300)],
                ['a.b.WAV', 'wav', genWav(300)],
                ['noext', 'mp3', genMp3(300)],
            ]) {
                it(`web.html第${i}個示範選取${name}: 以格式${format}播至結束, 其後不留計時器亦無訊息`, async function() {
                    await open(web)
                    await pick(i, name, buffer)
                    assert.deepEqual(await waitStop(i), { msg: '', live: [], opts: [format] })
                })
            }

            it(`web.html第${i}個示範選取內容非音訊之檔: 顯示錯誤訊息, 不留計時器`, async function() {
                await open(web)
                await pick(i, 'a.wav', Buffer.from('not audio'))
                assert.deepEqual(await waitStop(i), { msg: 'loaderror', live: [], opts: ['wav'] })
            })

            it(`web.html第${i}個示範播放中顯示進度, 改選他檔時只留後者之計時器, 按停止後不留計時器亦無訊息`, async function() {
                await open(web)
                await pick(i, 'a.wav', genWav(20500)) //時長不取整秒, 使howler之播畢計時器不計入live
                await page.waitForFunction((i) => /"tall":20\.5,/.test(document.querySelector(`#msg${i}`).textContent), i, { timeout: 20000 })
                await pick(i, 'b.wav', genWav(15500))
                assert.deepEqual((await get(i)).live, tms)
                await page.waitForFunction((i) => /"tall":15\.5,/.test(document.querySelector(`#msg${i}`).textContent), i, { timeout: 20000 })
                await page.locator('button').nth(i - 1).click()
                assert.deepEqual(await get(i), { msg: '', live: [], opts: ['wav', 'wav'] })
            })

        }

        it('web.html第2個示範之跳轉、暫停與續播皆有作用', async function() {
            await open(web)
            await pick(2, 'a.wav', genWav(20500))
            await page.waitForFunction(() => wh2.getSeek().t > 0, null, { timeout: 20000 })
            let r = await page.evaluate(async () => {
                let t = () => wh2.getSeek().t
                let wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
                window.fire(6000)
                let t1 = t()
                window.fire(9000)
                let t2 = t()
                await wait(100)
                let t3 = t()
                window.fire(12000)
                for (let i = 0; i < 500 && !(t() > t3); i++) {
                    await wait(10)
                }
                return { t1, still: t3 === t2, moved: t() > t3 }
            })
            assert.ok(r.t1 >= 10.25 && r.t1 < 20.5, String(r.t1))
            assert.deepEqual([r.still, r.moved], [true, true])
        })

        it('README〈用法〉之範例:選檔後顯示時間並播放, 失敗時於console輸出err.message', async function() {
            await open(`<!doctype html><meta charset="utf-8">${pickCode('## 用法')}`)
            let logs = []
            page.on('console', (m) => logs.push(m.text()))
            await pick(1, 'a.WAV', genWav(20000))
            await page.waitForFunction(() => /^00:0[1-9]\/00:20$/.test(document.querySelector('#msg').textContent), null, { timeout: 20000 })
            await pick(1, 'b.wav', Buffer.from('not audio'))
            for (let i = 0; i < 1000 && logs.length === 0; i++) {
                await page.waitForTimeout(10)
            }
            assert.equal(logs.length, 1)
            assert.match(logs[0], /^loaderror /)
            assert.deepEqual(await page.evaluate(() => window.opts), ['wav', 'wav'])
        })

    })

})
