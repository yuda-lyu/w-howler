# 回饋

本檔記錄任務中發現之自有套件、全域技能、全域設定之調整提案;只增不改,處置結果另記一列(`承接 #N`).一條一列.

| 日期 | 類別 | 對象 | 內容 | 依據 |
|---|---|---|---|---|
| 2026-12-29 | 自有套件 | w-howler | #1 宣告 `wsemi` 為依賴後,以 `evEmit` 取代就地實作之 `emitSafe`;跨套件規格不許另寫等價實作,本輪因不得新增依賴而就地實作 | `src/WHowler.mjs` 之 `emitSafe`;規則帳本 R7 |
| 2026-12-29 | 自有套件 | w-howler | #2 把 `w-playwright` 列為 `devDependencies`,使 `test/unit-browser-play.test.mjs` 之 11 案於 `npm test` 預設執行 | 未指定 `NODE_PATH` 時該 11 案為 pending;規則帳本〈測試〉 |
| 2026-12-29 | 自有套件 | w-audioplayer-vue | #3 未註冊 `error` 監聽函數,音源無法播放時畫面沒有任何提示;且失敗後不再有 `refresh` 與 `end`,不會自動播下一首.建議註冊 `error` 並顯示訊息 | `src/components/WAudioplayerVue.vue` 之 `mounted` 只註冊 `refresh`、`end` |
| 2026-12-29 | 自有套件 | w-audioplayer-vue | #4 清除全部項目時呼叫 `pause()` 而非 `stop()`,音源與計時器仍在,`refresh` 續發.建議改呼叫 `stop()` | `src/components/WAudioplayerVue.vue` 之 `adReset` |
| 2026-12-29 | 自有套件 | w-howler | #5 承接 #1、#2:皆已採納並完成 | `package.json`、規則帳本 R7 |
| 2026-12-30 | 自有套件 | w-howler | #6 跳轉時一併給 howler 聲音代號(`howl.seek(秒數, id)`):現只給秒數,恰等於聲音代號(首個音源為 1002,其後遞增)時 howler 視為查詢而不跳轉.只影響約 17 分鐘以上之音源且恰跳至該整數秒者 | `src/WHowler.mjs` 之 `seek`;howler 2.2.4 `src/howler.core.js` 之 `seek` 於只有一個引數時先比對聲音代號;規則帳本 L4.**處置(2026-12-30)**:主控裁定採用,已完成 |
| 2026-12-31 | 全域技能 | role-coder-for-test | #7 時有時無之瀏覽器現象:單一實例之案例在未修版本也多半通過,看不出修好沒有.建議於 `references/timer-tests.md` 或 `references/mutation.md` 加兩句:①這類案例於一案內同時起 10 個以上實例,並先證明未修版本連跑數次皆轉紅;②隨機順序之探測至少換三組種子,一組種子 0 筆不符不足為證 | 本套件 `test/unit-browser-play.test.mjs` 之 12 個音源一案:未修版本 6 次皆紅,單一音源時約 7～25%;暫停中連續跳轉之缺陷於第一組種子 240 次中 0 筆,換一組才出現 |
