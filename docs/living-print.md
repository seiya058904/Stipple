# The Living Print Studio · 本地交接

## 1. Baseline

起点 main = origin HEAD = 38d5f35983162b0838e1ecd3a28aae65e99b8444，初始无改动。Node 24.15、webpack 5.99.9、Mediabunny 1.49.0，npm test 10/10、npm run build 通过。Pages 从 main 用 Node 22、npm ci、test、build 发布 dist。本轮不触发发布。

原版已按需处理脏帧，复用纹理和 uniform，原尺寸单独输出，按需生成 mip，视频在 Worker 内同步消费解码表面并分块封装。保留这些路径和 Android sRGB 中转。先处理小幅人像网点遮挡、暗部线条及新增版种，再处理横滚库和预览空间，然后复测换版时网格分配、缩放和生命周期。

Windows Chrome 158.0.8127.108，ANGLE D3D11 RX 7900 XT。仓库根运行 `python -m http.server 43818 --bind 127.0.0.1`，打开 http://127.0.0.1:43818/dist/ ，控制台运行 `await (await import('/scripts/print-bench.js')).measure()`。首轮预热后六轮各 60 帧，GPU 查询批均值的中位数，ms/帧。固定 sample-frame.webp 放大至 3840×2160，上传一次。原版原尺寸 0.133、900 宽调阈值 0.058、Blueprint 粒度 1 调阈值 0.240、192 宽 Drypoint 0.065、原五版轮换 0.194、比较 0.0135。排除解码、上传、合成和编码。

实际文件用页面 Open file 依次加载 stipple/demo.mp4 和以下合成素材，1440×900 DPR 1，Vermilion 默认 18 fps，播放稳定后记录 3 秒 rAF 间隔，再测点击 Export video 至下载事件。每轮新浏览器。

```sh
ffmpeg -i stipple/demo.mp4 -f lavfi -i sine=frequency=660:sample_rate=48000 -t 5 -vf scale=3840:2160 -c:v libx264 -preset ultrafast -crf 19 -c:a aac 4k.mp4
```

检查人像和暗部辅用 scikit-image v0.24.0 的 astronaut.png 和 rocket.jpg，仅本地 QA。原尺寸输出留在仓库外。可在各阶段提交上重新构建。撤回时按逆序 git revert 对应本地提交，之后重新构建，不覆盖工作树。
