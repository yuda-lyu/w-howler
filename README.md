# w-howler
A wrapper howler for audio player.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![npm version](http://img.shields.io/npm/v/w-howler.svg?style=flat)](https://npmjs.org/package/w-howler) 
[![license](https://img.shields.io/npm/l/w-howler.svg?style=flat)](https://npmjs.org/package/w-howler) 
[![npm download](https://img.shields.io/npm/dt/w-howler.svg)](https://npmjs.org/package/w-howler) 
[![npm download](https://img.shields.io/npm/dm/w-howler.svg)](https://npmjs.org/package/w-howler)
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-howler.svg)](https://www.jsdelivr.com/package/npm/w-howler)

## 定位
於瀏覽器播放音訊並回報播放進度之工具

## 何時用 / 不適用
- 適用:網頁內以程式控制音訊之播放、暫停、續播、停止與跳轉(`seek` 給 0～1 之比例)
- 適用:需要播放進度百分比與時間字串之事件以更新畫面
- 不適用:Node 端播放(本套件須在瀏覽器執行)
- 不適用:要音量、倍速、循環或多音軌同時播放者(未提供這些操作,每個實例同時只播一個音源)
- 不適用:Vue 之音訊播放器畫面元件請用 `w-audioplayer-vue`
- 不適用:音訊或影片轉檔請用 `w-ffmpeg`

## API 一覽
<!-- wpt:api:start -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WHowler |  | 封裝音頻播放Howler |

<!-- wpt:api:end -->

## Example
To view some examples for more understanding, visit examples:

> **audio play:** [web](https://yuda-lyu.github.io/w-howler/examples/web.html) [[source code](https://github.com/yuda-lyu/w-howler/blob/master/docs/examples/web.html)]

## Installation

### In a browser(UMD module):

Add script for w-howler.
```alias
<script src="https://yuda-lyu.github.io/w-howler/dist/w-howler.umd.js"></script>
```

#### Example for audio play:
> **Link:** [[dev source code](https://github.com/yuda-lyu/w-howler/blob/master/web.html)]
```alias
<body>

    <script>
        let WHowler = window['w-howler']
    </script>

    <div style="margin:20px; padding-bottom:10px;">
        <div style="font-size:1.5rem; padding-bottom:5px;">1. Normal play</div>
        <input type="file" onchange="whPlay1(this)">
        <pre id="msg1"></pre>
        <button onclick="whStop1()">stop</button>
    </div>

    <script>
        let wh1 = new WHowler()

        function whPlay1(ele){
            let files=ele.files
            let file=files[0]
            let src=URL.createObjectURL(file)

            //play
            wh1.play(src)

            //getSeek
            setInterval(function(){
                document.querySelector('#msg1').innerHTML=JSON.stringify(wh1.getSeek())
            },1000)

        }

        function whStop1(){
            wh1.stop()
        }

    </script>

    <div style="margin:20px; padding-bottom:10px;">
        <div style="font-size:1.5rem; padding-bottom:5px;">2. Function play</div>
        <input type="file" onchange="whPlay2(this)">
        <pre id="msg2"></pre>
        <button onclick="whStop2()">stop</button>
    </div>

    <script>
        let wh2 = new WHowler()

        function whPlay2(ele){
            let files=ele.files
            let file=files[0]
            let src=URL.createObjectURL(file)

            //play
            wh2.play(src)

            //getSeek
            setInterval(function(){
                document.querySelector('#msg2').innerHTML=JSON.stringify(wh2.getSeek())
            },1000)

            //seek to 50% in 6 sec.
            setTimeout(function(){
                wh2.seek(0.5)
            },6000)

            //pause in 9 sec.
            setTimeout(function(){
                wh2.pause()
            },9000)

            //resume in 12 sec.
            setTimeout(function(){
                wh2.resume()
            },12000)

        }

        function whStop2(){
            wh2.stop()
        }

    </script>

</body>
```

## 用法
改寫自 `web.html`(精簡,改以 `refresh` 事件顯示播放進度):
```alias
<script src="https://yuda-lyu.github.io/w-howler/dist/w-howler.umd.js"></script>
<input type="file" onchange="play(this)">
<pre id="msg"></pre>
<script>
    let WHowler = window['w-howler']
    let wh = new WHowler()
    wh.on('refresh', (r) => {
        document.querySelector('#msg').textContent = r.timeShow //目前時間/總長
    })
    wh.on('error', ({ err }) => console.log(err.message, err.cause))
    function play(ele) {
        let file = ele.files[0]
        let ext = file.name.split('.').pop().toLowerCase() //格式須為小寫
        wh.play(URL.createObjectURL(file), ext) //另有pause、resume、stop、seek
    }
</script>
```

一個實例同時只播一個音源,再次呼叫 `play` 即停止前一個.停止、播畢或失敗後即無音源.

| 方法 | 說明 |
| --- | --- |
| `play(src, format)` | 播放.`src` 為網址或 base64 之 data URL,`format` 為副檔名(未給或 `null` 為 `'mp3'`);兩者皆可為非空字串或非空字串陣列.輸入無效時發出 `error`,且不停止播放中之音源 |
| `pause()`、`resume()` | 暫停、由暫停處續播.載入中亦可呼叫:載入中暫停者於載入完成後不開始播放,續播後才播放.未暫停時續播不動作 |
| `stop()` | 停止並釋放音源,不發出 `end`;載入中亦可呼叫 |
| `seek(r)` | 跳至比例 `r` 處(0～1 之數字;小於 0 視為 0,大於 1 視為 1).其他輸入或時長尚不可得時不動作 |
| `getSeek()` | 回傳 `{ t, tall, r }`:目前秒數、總秒數、比例;時長不可得時(如載入中)`tall` 與 `r` 為 0.無音源時回傳 `null` |
| `getState()` | 回傳 `'loading'`、`'loaded'` 或 `'unloaded'`;無音源時回傳 `null` |
| `on`、`once`、`off` 等 | 同 eventemitter3 |

| 事件 | 時機 | 內容 |
| --- | --- | --- |
| `refresh` | 有音源時約每 50 毫秒一次(暫停時亦然),呼叫 `seek` 後另發一次 | `{ prog, timeNow, timeEnd, timeShow }`:百分比(0～100)、目前時間、總長、`目前時間/總長`;時長不可得時 `prog` 為 0,`timeEnd` 為 `00:00` |
| `end` | 播畢時一次 | 無 |
| `error` | 失敗時一次 | `{ err }`:`err` 為 `Error`,其 `message` 見下表,`cause` 為原因 |

| `err.message` | 意義 |
| --- | --- |
| `invalid src: must be …`、`invalid format: must be …` | `play` 之輸入無效(無 `cause`),播放中之音源不受影響.`…` 為應給之種類 |
| `can not play` | 建立、播放或暫停時拋錯 |
| `loaderror` | 載入或解碼失敗,或格式不支援 |
| `playerror` | 瀏覽器不允許播放 |

監聽函數拋錯(或 `async` 監聽函數被拒絕)時,不影響其他監聽函數與播放,只於 console 輸出事件名稱與錯誤類型;需要細節者請於監聽函數內自行攔截.

## Breaking changes

### 晚於 1.0.50 之版本

正常播放時事件之次序與內容不變.下列情形之行為改變:

| 項目 | 改前 | 改後 | 使用端 |
| --- | --- | --- | --- |
| 停止、播畢或失敗之後 | `getState()` 為 `'unloaded'`,`getSeek()` 為物件,`refresh` 仍持續發出 | 兩者皆為 `null`,不再發出 `refresh` | 以 `getState() === 'unloaded'` 判斷已停止者改為判斷 `null`;需要把進度歸零者於呼叫 `stop` 後或 `end`、`error` 事件內自行處理 |
| `error` 事件之內容 | `err` 為 `'loaderror'`、`'playerror'`,或 `{ from, err }` | `err` 一律為 `Error` | `err === 'loaderror'` 改為 `err.message === 'loaderror'`;`err.from`、`err.err` 改為 `err.message`(`'can not play'`)、`err.cause` |
| 格式不支援 | 不發出任何事件 | 發出 `error`(`loaderror`) | 有 `error` 監聽函數者會收到 |
| 載入中停止或換曲 | 前一個音源可能再發出 `error` 或 `end`,並停止新播放者 | 只有目前之音源會發出事件 | 為此加上之延遲或重試可移除 |
| `play` 之輸入無效 | 先停止播放中之音源 | 發出 `error`,不停止播放中之音源 | 要停止者自行呼叫 `stop()` |
| `src` 為陣列而含非字串之元素 | 略過該元素,播放其餘者 | 整個輸入無效 | 先濾除非字串之元素 |
| `format` 為 `null`、`''` 或非字串 | 交由 howler 依網址判斷 | `null` 為 `'mp3'`,其餘為無效輸入 | 請給實際之副檔名 |
| `seek` 之輸入 | 數字字串、`null`、布林等會被轉為數字;小於 0 者無作用,大於 1 者超出時長 | 只收有限數字,並限制於 0～1 | 字串先轉為數字 |
| 時長不可得時 | `r`、`prog` 為 `NaN`(或 `Infinity`) | 為 0 | 以 `isNaN` 判斷載入中者改為 `getState() === 'loading'` 或 `getSeek().tall === 0` |
| 未暫停時呼叫 `resume` | 另起一個聲音而疊播 | 不動作 | 無;為此加上之判斷可移除 |
| 音源為不同網域而伺服器未允許跨網域讀取,或載入時連線中斷 | 載入完成而不播放,也不發出任何事件 | 以 HTML5 播放,仍失敗者發出 `error` | 無 |
| `pause`、`resume` 於 howler 拋錯時 | 不處理 | 發出 `error`(`can not play`)並釋放音源 | 有 `error` 監聽函數者會收到 |
| 監聽函數拋錯 | 成為未捕捉之例外,其後之監聽函數收不到該事件 | 只輸出於 console,其餘照常 | 靠全域錯誤事件收集者改於監聽函數內自行攔截 |

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-howler/global.html).