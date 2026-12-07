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
    wh.on('error', (e) => console.log(e))
    function play(ele) {
        let file = ele.files[0]
        let ext = file.name.split('.').pop()
        wh.play(URL.createObjectURL(file), ext) //另有pause、resume、stop、seek
    }
</script>
```

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-howler/global.html).