# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

盤點指令於套件根執行(Git Bash),命中數須與所列相符.測試檔簡稱:session=`test/unit-session.test.mjs`,progress=`test/unit-progress.test.mjs`,listener=`test/unit-listener.test.mjs`,browser=`test/unit-browser-play.test.mjs`,example=`test/unit-example.test.mjs`.

## R1 一次播放為一個工作階段

- 規則:每次 `play` 建立一個工作階段(howler、refresh 計時器與播放狀態),目前者存於 `ses`,無音源時 `ses` 為 `null`.howler 之實例、refresh 計時器與呼叫 `seek` 後另發 `refresh` 之計時器(`tmSeek`)只由所屬之工作階段持有,不另存於實例屬性或其他變數.
- 規則:延後執行之動作皆有持有者,並由 `stop()` 清除(R2).僅二例外:輸入無效之 `error` 與任何音源無關,不持有不取消;建立 howler 時拋錯之 `error` 沒有工作階段可持有,由 `tmFail` 持有.
- 盤點:`grep -c "new Howl(" src/WHowler.mjs` 得 1;`grep -c "setInterval(" src/WHowler.mjs` 得 1;`grep -c "setTimeout(" src/WHowler.mjs` 得 2(`seek` 與 `emitError`).
- 測試:session〈正常播放〉〈換曲〉.

## R2 收尾只有一處

- 規則:停止、換曲、播畢、任何失敗皆經 `stop()` 收尾:清計時器、卸載 howler、`ses` 設為 `null`,可重複呼叫.不以輪詢等待卸載:howler 2.2.4 之 `unload()` 會先停止播放,載入中呼叫亦立即生效(升級 howler 時以 browser 重驗).
- 規則:`stop()` 所清之計時器為 refresh 計時器、`tmSeek` 與 `tmFail`;`tmFail` 於判斷 `ses` 為 `null` 之前清除,因失敗之播放沒有工作階段.
- 盤點:`grep -c "clearTimeout(" src/WHowler.mjs` 得 3(`stop()` 2,`seek` 重排 1);`grep -c "clearInterval(" src/WHowler.mjs` 得 1;`grep -c "\.unload()" src/WHowler.mjs` 得 1(於 `unload` 函數內);`grep -c "ses = null" src/WHowler.mjs` 得 2(宣告與 `stop()`).
- 停止、播畢或失敗之後:`getState()`、`getSeek()` 回 `null`,`seek`、`pause`、`resume`、`stop` 不動作不拋錯,不再發 `refresh`.
- 測試:session〈停止〉〈失敗〉、〈換曲〉之跳轉後換曲者;browser 播放至結束、載入中停止.

## R3 只有目前之工作階段可發事件與改狀態

- 規則:howler 之事件為非同步送達,可能晚於停止或換曲.監聽函數皆先比對 `ses !== one`,已收尾者不發事件、不影響目前之音源,只再卸載一次(載入中卸載後若連線失敗,howler 會改以 HTML5 重新載入該音源).
- 規則:監聽函數於建構 `Howl` 時以 `onload`、`onloaderror`、`onplayerror`、`onend` 給予,不於建構後以 `on` 註冊:howler 於建構途中即可能發出 `loaderror`(格式不支援、瀏覽器無音訊功能),其後才註冊者收不到.
- 盤點:`grep -c "ses !== one" src/WHowler.mjs` 得 4(`finish`、`onHowl`、`onload` 與 `onseek`),`grep -c "ses === one" src/WHowler.mjs` 得 2(`onHowl` 於同步之後、`onpause`);`grep -nE "howl\.on\(" src/WHowler.mjs` 得 0.
- 測試:session〈換曲〉〈停止〉、〈失敗〉之建構途中者;browser 載入中換曲(data URL、網址)、載入中停止、連線中斷、格式不支援.

## R4 失敗一律以 error 事件告知

- 規則:內容為 `{ err }`,`err` 為 `Error`,`message` 為固定字樣,原因放 `err.cause`;沒有原因者不設 `cause` 屬性(`'cause' in err` 為 `false`),原因為 0、空字串、`null` 者照設.

| message | 時機 | cause | 音源 |
|---|---|---|---|
| `invalid <src 或 format>: must be a non-empty string or a non-empty array of non-empty strings`(跨套件規格〈輸入參數之檢測機制〉之訊息格式) | 輸入無效 | 無 | 不影響播放中者 |
| `can not play` | 建立 howler、播放或暫停時拋錯 | 所拋之錯誤 | 已釋放 |
| `loaderror` | 載入或解碼失敗、格式不支援 | howler 所給之字串或代碼 | 已釋放 |
| `playerror` | 瀏覽器不允許播放 | howler 所給之字串或錯誤 | 已釋放 |

- 輸入無效與建立 howler 時之拋錯由 `play` 之呼叫當下得知,延後 1 毫秒發出,使呼叫 `play` 後才註冊之監聽函數亦能收到.
- 規則:延後之 `can not play` 屬該次 `play`:發出前已有輸入有效之 `play` 或 `stop` 者不發;其間只有輸入無效之 `play` 者照發.輸入無效之 `error` 不因其後之 `play`、`stop` 取消.
- 盤點:`grep -c "genErr(" src/WHowler.mjs` 得 5(定義 1,使用 4);`grep -c "emitError(" src/WHowler.mjs` 得 4(定義 1,使用 3).
- 測試:session〈失敗〉〈play之輸入〉;browser 四種失敗.

## R5 進度之值恆為有限數

- 規則:`getSeek()` 為唯一取值處,`refresh` 之內容由它導出.秒數與時長非正之有限數者(載入中為 0,串流為 `Infinity`)視為 0;時長為 0 時 `r`、`prog` 為 0,`timeEnd` 為 `00:00`.故時間字串不含 `NaN`、`Infinity` 與負號.
- 規則:時長可得時,秒數先以時長為上限,再導出 `r`、`prog` 與時間字串,故 `r` 不大於 1,`prog` 不大於 100,`timeNow` 不大於 `timeEnd`.howler 之秒數以經過時間推算,主執行緒忙碌而播畢之事件未送達前會大於時長.
- 規則:播畢時 howler 先把秒數歸零才送出 `end`,其間 `getSeek()` 取時長而不回到 0.以[秒數為 0、應為播放中(`on`)、沒有未完成之跳轉、`playing()` 為 `false`、`state()` 為 `'loaded'`]判定;末項因 HTML5 於跳轉後重新緩衝時 `playing()` 亦為 `false`.
- 規則:`seek` 後另發之 `refresh` 於同一段程式內連續呼叫者只發一次,停止或換曲後不發,`howl.seek()` 拋錯者不另排(先前所排者照發).
- 規則:`seek(r)` 只收有限數字,小於 0 視為 0,大於 1 視為 1;其他型別(含數字字串與布林)及時長不可得時不動作.
- 規則:跳轉一律經工作階段之 `jump`(R8);尚未套用或完成者之目標記於 `at`,其間 `getSeek()` 取 `at`.
- 盤點:`grep -c "\.duration()" src/WHowler.mjs` 得 1;`grep -c "fmtTime(" src/WHowler.mjs` 得 3(定義 1,使用 2,皆取自 `getSeek()`).
- 盤點:`grep -c "Math.min(t, tall)" src/WHowler.mjs` 得 1(於 `getSeek()`).
- 測試:progress 全檔;browser 暫停跳轉、跳至大於 1 之比例、音源結尾時主執行緒忙碌、載入中暫停後跳轉.

## R6 輸入檢測先於任何動作

- 規則:`play(src, format)` 之 `src`、`format` 須為非空字串(長度大於 0),或元素皆為非空字串之非空陣列;`format` 未給或 `null` 為 `'mp3'`,不由網址判斷.檢測在 `stop()` 之前.
- 規則:陣列由索引 0 起逐項檢查,遇無效(含空洞)即停,不先複製整個陣列;各項只讀取一次,交給 howler 者為檢查通過之副本.
- 盤點:`grep -c "getStrs(" src/WHowler.mjs` 得 3(定義 1,使用 2).
- 測試:session〈play之輸入〉.

## R7 事件經 evEmit 送出

- 規則:`refresh`、`end`、`error` 皆經 wsemi 之 `evEmit` 逐一呼叫監聽函數,並給 `funError`(否則它會另發內容不同之 `error` 事件),由 wsemi 之 `getDiag` 以 `console.error` 輸出.事件物件以 wsemi 之 `evem` 建立.同步拋錯或所回傳之 Promise 被拒絕者,不影響其他監聽函數與播放,不成為未捕捉之例外,只於 console 輸出固定字樣與錯誤類型,不輸出拋出值.
- eventemitter3 之 `emit('error')` 於沒有監聽者時不拋錯(與 Node 之 EventEmitter 不同).
- 盤點:`grep -cE "ev\.emit\(" src/WHowler.mjs` 得 0;`grep -c "evEmit(" src/WHowler.mjs` 得 1.
- 測試:listener 全檔.

## R8 一個音源只有一個聲音,howler 依使用端之意向同步

- 規則:`play`、`pause`、`resume` 只改工作階段之 `want`(是否要播放),由 `sync` 使 howler 與之一致:載入完成(`loaded`)後才要求播放;以首次 `play()` 所得之代號 `id` 指定同一個聲音;已要求播放而 howler 尚未發出 `play` 事件者(`busy`,如瀏覽器尚未允許出聲、HTML5 之播放為非同步)不再呼叫 howler,待其事件送達再同步;先前之暫停尚在 howler 之佇列者(`playing(id)` 仍為 `true`)待其 `pause` 事件.
- 規則:`jump(t)` 跳轉:前一動作尚未完成(`busy`)者只記下 `at`,待其完成時由 `onHowl` 套用,連續多次者只套用最後一次;播放中者設 `busy`,待 `seek` 事件才算完成;暫停中(含載入後尚未播放過)者只記下 `at`,續播時由 `seekAt` 於 `play` 之前套用一次,howler 拋錯者由原位置起播.
- 規則:howler 之事件不依發出之先後送達(皆以 `setTimeout 0` 送出,巢狀較深者被瀏覽器延後約 4 毫秒),故事件只用來得知所要求之動作已完成,不據以改記為已暫停:`pause` 事件只觸發 `sync`;`seek` 事件以數目辨認,`seekHowl` 每跳轉一次加一(`nSeek`),全數送達且有播放中之跳轉待完成(`seeking`)者才算完成.
- 理由:以 HTML5 播放時,howler 對播放中之跳轉先停下,稍後才另行播放,其間之 `pause` 會被蓋過;播放尚未實際開始時之跳轉只排入佇列而不執行.瀏覽器之 `<audio>` 於前一次跳轉完成前連續跳轉者,時有時無地停在跳轉中而不能播放,故暫停中不逐次轉給 howler.
- 理由:howler 2.2.4 於播放中、載入中或尚未允許出聲時再收到不帶代號之 `play()` 會另起一個聲音而疊播;連線失敗改以 HTML5 重新載入時丟棄先前排入之 `play`(升級 howler 時以 browser 重驗).
- 盤點:`grep -c "howl\.play(" src/WHowler.mjs` 得 2、`grep -c "howl\.pause(" src/WHowler.mjs` 得 1,皆於 `sync` 內;`grep -c "howl\.seek(t" src/WHowler.mjs` 得 1,於 `seekHowl` 內.
- 測試:session〈暫停與續播〉、progress〈seek〉;browser 播放中續播、載入中暫停、不同網域、載入時連線中斷、尚未允許出聲、跳轉後隨即暫停、續播後隨即跳轉、暫停中連續跳轉(兩種播放方式,HTML5 另以 12 個音源同時驗).

## R9 公開之示範與程式相符

- 規則:`web.html` 與 README〈Example for audio play〉之示範相同,改其一即同改另一.示範以 `function({ err })` 收 `error` 並顯示 `err.message`;由檔名取小寫之副檔名給 `format`,沒有副檔名者不給;停止、播畢、失敗與改選他檔時清除自己所起之計時器.
- 測試:example 全檔(取 `web.html` 與 README 之內容於真瀏覽器執行,選取 mp3、wav、副檔名為大寫、沒有副檔名與內容非音訊之檔).

## 測試

| 檔 | 對象 | 方式 |
|---|---|---|
| session、progress | R1～R6 | 替身 `Howl`(`test/tools/fakeHowl.mjs`)與假時鐘 |
| listener | R7 | 替身 `Howl` 與真計時器 |
| browser | R1～R6、R8 | 真瀏覽器(無頭,經 `w-playwright`)、真 howler、程式產生之短音源(`test/tools/browserPage.mjs`),不連外 |
| example | R9 | 真瀏覽器執行示範頁,其所載入之套件檔改由 `src` 即時打包者供應,不連外 |

- 全部:`npm test`.單檔:`npx mocha --no-parallel test/unit-session.test.mjs`.
- browser 驗[瀏覽器尚未允許出聲]者用 `newQuietPage`:Playwright 之 `evaluate` 視同使用者操作,會解除該限制,故以頁面載入時之腳本執行、以 console 回報.計算起播次數須排除 howler 自己之試播(長度 1 之緩衝、無音源之 audio 元素).
- 替身之 `Howl` 於 `src/WHowler.mjs` 載入時取得,故測試一律經 `fakeHowl.mjs` 之 `loadWHowler` 取 `WHowler`,不直接匯入 `src`.
- 假時鐘以 `tick` 逐毫秒推進:一次推進多毫秒時,回呼內再排入之計時器不會觸發.

## 已知界限

- L1 建立 howler 時拋錯(如 base64 不合法)者,該實例未交出,無法卸載,會留在 howler 之全域清單;不發聲亦不載入,影響僅為少量記憶體.
- L2 只含空白之字串依〈R6〉為有效輸入,由 howler 以 `loaderror` 告知.
- L3 `format` 區分大小寫(howler 之規則),由檔名取得者須先轉小寫.
- L4 尚未播放過(載入中即暫停)之音源沒有聲音代號,此時跳轉之秒數恰等於 howler 之聲音代號(首個音源為 1002,其後遞增)者不跳轉:howler 之 `seek` 只給一個引數時先視為代號.播放過者一併給代號,不受影響(2026-12-30).
