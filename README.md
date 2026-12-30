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
<body style="padding:0; margin:0; font-family:'Microsoft JhengHei','Avenir','Helvetica';">

    <script>
        let WHowler = window['w-howler']

        //getFormat, 由檔名取小寫之副檔名作為格式, 因選檔所得之blob網址無副檔名; 檔名亦無副檔名者不給(以mp3處理)
        function getFormat(name){
            let m=name.match(/\.([^.]+)$/)
            return m?m[1].toLowerCase():undefined
        }
    </script>

    <div style="margin:20px; padding-bottom:10px;">
        <div style="font-size:1.5rem; padding-bottom:5px;">1. Normal play</div>
        <input type="file" onchange="whPlay1(this)">
        <pre id="msg1"></pre>
        <button onclick="whStop1()">stop</button>
    </div>

    <script>
        let wh1=null

        function whPlay1(ele){
            let src
            let format
            try{
                let files=ele.files
                let file=files[0]
                src=URL.createObjectURL(file)
                format=getFormat(file.name)
            }
            catch (e) {
                return
            }

            //whStop1
            whStop1()

            //play
            wh1 = new WHowler()
            wh1.play(src,format)

            //getSeek
            wh1.timer=setInterval(function(){
                document.querySelector('#msg1').innerHTML=JSON.stringify(wh1.getSeek())
            },1000)

            //error
            wh1.on('error',function({ err }){
                whStop1()
                document.querySelector('#msg1').innerHTML=err.message
            })

            //end
            wh1.on('end',function(){
                whStop1()
            })

        }

        function whStop1(){
            try{
                wh1.stop()
                clearInterval(wh1.timer)
            }
            catch(e){
                // console.log(e)
            }
            wh1=null
            document.querySelector('#msg1').innerHTML=''
        }

    </script>

    <div style="margin:20px; padding-bottom:10px;">
        <div style="font-size:1.5rem; padding-bottom:5px;">2. Function play</div>
        <input type="file" onchange="whPlay2(this)">
        <pre id="msg2"></pre>
        <button onclick="whStop2()">stop</button>
    </div>

    <script>
        let wh2=null

        function whPlay2(ele){
            let src
            let format
            try{
                let files=ele.files
                let file=files[0]
                src=URL.createObjectURL(file)
                format=getFormat(file.name)
            }
            catch (e) {
                return
            }

            //whStop2
            whStop2()

            //play
            wh2 = new WHowler()
            wh2.play(src,format)

            //getSeek
            wh2.timer=setInterval(function(){
                document.querySelector('#msg2').innerHTML=JSON.stringify(wh2.getSeek())
            },1000)

            //steps, 於whStop2清除, 故停止、播畢、失敗或改選他檔後不再執行
            wh2.steps=[

                //seek, 第6秒seek指定比例位置
                setTimeout(function(){
                    console.log('wh2.seek(0.5)')
                    wh2.seek(0.5) //直接跳到歌曲一半處
                },6000),

                //pause, 第9秒pause
                setTimeout(function(){
                    console.log('wh2.pause')
                    wh2.pause()
                },9000),

                //resume, 第12秒resume
                setTimeout(function(){
                    console.log('wh2.resume')
                    wh2.resume()
                },12000),

            ]

            //error
            wh2.on('error',function({ err }){
                whStop2()
                document.querySelector('#msg2').innerHTML=err.message
            })

            //end
            wh2.on('end',function(){
                whStop2()
            })

        }

        function whStop2(){
            try{
                wh2.stop()
                clearInterval(wh2.timer)
                wh2.steps.forEach(function(t){
                    clearTimeout(t)
                })
            }
            catch(e){
                // console.log(e)
            }
            wh2=null
            document.querySelector('#msg2').innerHTML=''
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
| `play(src, format)` | 播放.`src` 為網址或 base64 之 data URL,`format` 為小寫之副檔名;兩者皆可為非空字串或非空字串陣列.未給 `format` 或為 `null` 者以 `'mp3'` 處理,不由網址判斷:非 mp3 者須給予,選檔所得之 `blob:` 網址與無副檔名之網址亦同.輸入無效時發出 `error`,且不停止播放中之音源 |
| `pause()`、`resume()` | 暫停、由暫停處續播.載入中亦可呼叫:載入中暫停者於載入完成後不開始播放,續播後才播放.未暫停時續播不動作 |
| `stop()` | 停止並釋放音源,不發出 `end`;載入中亦可呼叫 |
| `seek(r)` | 跳至比例 `r` 處(0～1 之數字;小於 0 視為 0,大於 1 視為 1).其他輸入或時長尚不可得時不動作 |
| `getSeek()` | 回傳 `{ t, tall, r }`:目前秒數(時長可得時不超過總秒數)、總秒數、比例(0～1);時長不可得時(如載入中)`tall` 與 `r` 為 0.無音源時回傳 `null` |
| `getState()` | 回傳 `'loading'`、`'loaded'` 或 `'unloaded'`;無音源時回傳 `null` |
| `on`、`once`、`off` 等 | 同 eventemitter3 |

| 事件 | 時機 | 內容 |
| --- | --- | --- |
| `refresh` | 有音源時約每 50 毫秒一次(暫停時亦然),呼叫 `seek` 後另發一次(連續呼叫者合為一次;其後隨即停止或換曲者不發) | `{ prog, timeNow, timeEnd, timeShow }`:百分比(0～100)、目前時間、總長、`目前時間/總長`;時長不可得時 `prog` 為 0,`timeEnd` 為 `00:00` |
| `end` | 播畢時一次 | 無 |
| `error` | 失敗時一次;除輸入無效者外,發出前已再播放或停止者不發 | `{ err }`:`err` 為 `Error`,其 `message` 見下表,`cause` 為原因 |

| `err.message` | 意義 |
| --- | --- |
| `invalid src: must be …`、`invalid format: must be …` | `play` 之輸入無效(無 `cause` 屬性),播放中之音源不受影響.`…` 為應給之種類 |
| `can not play` | 建立、播放或暫停時拋錯 |
| `loaderror` | 載入或解碼失敗,或格式不支援 |
| `playerror` | 瀏覽器不允許播放 |

監聽函數拋錯(或 `async` 監聽函數被拒絕)時,不影響其他監聽函數與播放,只於 console 輸出事件名稱與錯誤類型;需要細節者請於監聽函數內自行攔截.

## Breaking changes

### 晚於 1.0.52 之版本

下列情形之行為改變,其餘不變.音源為不同網域而伺服器未允許跨網域讀取,或載入時連線中斷者,以 HTML5 播放:

| 項目 | 改前 | 改後 | 使用端 |
| --- | --- | --- | --- |
| 以 HTML5 播放時,呼叫 `seek` 後隨即 `pause` | 可能仍繼續播放 | 停在新位置 | 無;為此加上之延遲可移除 |
| 以 HTML5 播放時,呼叫 `resume` 後隨即 `seek` | 可能不跳轉 | 由新位置播放 | 同上 |
| 以 HTML5 播放時,於暫停中連續 `seek`(如拖曳進度條)後 `resume` | 可能停住而不播放 | 由最後一次之位置播放 | 無 |
| 播畢而 `end` 尚未發出之瞬間 | `getSeek()` 與 `refresh` 可能回到 0 | 為總秒數,百分比 100 | 無 |

### 晚於 1.0.51 之版本

正常播放時事件之次序與內容不變.下列情形之行為改變:

| 項目 | 改前 | 改後 | 使用端 |
| --- | --- | --- | --- |
| 音源結尾時頁面忙碌,目前秒數大於總秒數 | `getSeek()` 之 `t` 大於 `tall`、`r` 大於 1,`refresh` 之 `prog` 大於 100,`timeNow` 大於 `timeEnd` | `t` 不超過 `tall`,`r` 至多為 1,`prog` 至多為 100,`timeNow` 不超過 `timeEnd` | 無;為此加上之限制可移除 |
| `play` 於建立音源時失敗(如 base64 不合法),而於其 `error` 發出前再播放或停止 | 仍發出 `error`(`can not play`),其時已為新音源或已停止 | 不發出;連續失敗者只發最後一次 | 以 `error` 之次數計算失敗之音源者,須待 `error` 發出後才播放下一個 |
| 呼叫 `seek` 後隨即換曲 | 新音源於約 1 毫秒時多發一次 `refresh`(百分比為 0) | 不發出 | 無 |
| 同一段程式內連續多次呼叫 `seek` | 每次各另發一次 `refresh` | 合為一次,內容為最後之位置 | 以 `refresh` 之次數計算跳轉次數者改為自行計數 |
| 跳轉於 howler 拋錯時 | 仍另發一次 `refresh` | 不另發 | 無 |
| 跳轉之目標恰為某些整數秒(1002 秒以上,約 17 分鐘以上之音源才可能遇到) | 不跳轉 | 照常跳轉 | 無 |
| 輸入無效之 `err` | 帶有值為 `undefined` 之 `cause` 屬性 | 無 `cause` 屬性 | 以 `'cause' in err` 判斷者留意;讀取 `err.cause` 者不受影響 |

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