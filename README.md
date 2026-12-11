# 🌙 夜宿火车

> **本项目已停止维护（2026-12-11）。** 功能全部并入 [车次罗盘](https://et4f.github.io/train-compass/?tab=city)：
> 「看一座城」就是这里的全部功能，「看两座城」解决「两座城市之间怎么走」。
>
> 线上页面 https://et4f.github.io/night-train/ 保留可访问，用于老链接跳转，但**不再更新**——
> 数据抓取、界面改动都去 [et4f/train-compass](https://github.com/et4f/train-compass)。

> 选一座城市，看看一晚上的火车能把你带到哪儿。

[![在线体验](https://img.shields.io/badge/在线体验-et4f.github.io-2f6fed)](https://et4f.github.io/night-train/)
[![国内镜像](https://img.shields.io/badge/国内镜像-workers.dev-f38020)](https://night-train.etaf0305.workers.dev/)
[![License](https://img.shields.io/badge/license-MIT-3da639)](LICENSE)
[![AI](https://img.shields.io/badge/AI-dsv4.1flash-7c3aed)](#关于-ai)

![界面](screenshot.png)

输入一座城市，列出**所有能坐一夜卧铺车抵达的城市**——傍晚上车、清晨到站，
把一晚住宿睡在铁轨上。

- 🌙 **两个方向**：从这里出发能睡到哪 / 哪些城市能一夜睡到这儿
- 📊 **夜宿指数**：按发车时间、到达时间、车上时长加权打分，90 分以上是
  「睡前不用赶、醒来正好七八点」
- 🗺️ **官方地图**：自然资源部标准地图，审图号 GS(2016)1614，含南海诸岛与台湾
- 🌦️ **到达地天气**：今晚几度、明早下车几度、要不要带伞
- 📅 **出行日期**：今天起往后一排日期，点哪天只看哪天，也可以多选、或点「全部」看整周；只在部分日子开行的车会标出「每周X」
- 💰 **硬卧估算**：每趟车标出大概卧铺价（普速给硬卧、动车给二等座），按折线里程 × 车种费率算，误差约 ±30%
- ☀️ **白天 / 夜间**两套配色，一键切换

## 在线体验

**<https://et4f.github.io/night-train/>**

> 国内访问 github.io 偏慢，另有一个 Cloudflare 镜像（部署方法见 [DEVELOPMENT.md](DEVELOPMENT.md#国内访问为什么慢怎么解)）：
>
> **<https://night-train.etaf0305.workers.dev>**

## 开始使用

**直接用（推荐）**：下载 [`夜宿火车-便携版.zip`](https://github.com/et4f/night-train/releases)，
解压后双击 `夜宿火车.html`。单个文件约 1 MB，不需要安装、不需要联网。

**本地跑开发版**（需要 Node.js 18+，零依赖）：

```bash
node server/server.mjs      # 或双击 start.bat
# → http://127.0.0.1:8787
```

## 数据

来自中国铁路 12306 公开时刻表。按 **2026 版《列车车次编排规定》** 覆盖六类车次：高速（X/G/T/K）、动集（D）、城际（C）、市郊（S）、普速（Z/N/V）、普速旅游（Y）。11 月下旬起普速车次正从 T/K 迁到 Z/N/V，过渡期新旧并存。

| | |
| --- | --- |
| 车次 | 约 2100 趟（随每日更新浮动） |
| 车站 | 约 1500 座 |
| 城市 | 约 340 座 |

时刻是**运行图计划时刻**，不是当日实际开行，出行前请以 12306 为准；
不含票价、余票、卧铺席别；只收夜间开行的车次：白天跑的高速、动集、城际、市郊一律不收，普速全收。

**哪天开行**不是手工标的：每天抓一次「今天有哪些车次开行」，攒十来天的记录后，按**星期几**反推每趟车的开行规律
（某个星期几的每一次观察里都有它，才算它那天开；一周七天都开的不做限制）。这样数据放旧了也还能对上，
抓取有洞时宁可多显示也不把车藏起来。

更新数据（约 3–5 分钟）：

```bash
node scripts/01-fetch-index.mjs      # 车次索引
node scripts/02-fetch-schedules.mjs  # 经停时刻（可断点续传）
node scripts/03-build.mjs            # 生成 data/app.json
node scripts/07-build-docs.mjs       # 重建 docs/
```

或直接双击 `refresh.bat`。仓库每天北京时间 06:00–06:30 之间（随机）会自动做一次同样的更新并发布。

## 地图

底图取自**自然资源部「标准地图服务」**发布的《中国地图》1:6000 万，
**审图号 GS(2016)1614**，完整包含南海诸岛、台湾岛、钓鱼岛，未作任何裁切。

程序用双标准纬线等角圆锥投影把经纬度贴到图上（参数由图上经纬网反推拟合）。

> ⚠️ 使用该底图须遵守标准地图服务的规定：不得修改地图内容、不得裁掉南海诸岛、
> 必须标注审图号。

## 关于 AI

本项目由 **dsv4.1flash** 于 2026 年 11 月生成，人类负责需求、验收与发布。

GitHub 对 AI 辅助编写代码**没有强制标注要求**——平台政策里唯一相关的条款是
[GitHub Synthetic Media and AI Tools](https://docs.github.com/en/site-policy/acceptable-use-policies/github-synthetic-media-and-ai-tools)，
它只禁止用 AI 生成违法内容（CSAM、极端主义宣传、未经同意的私密影像），与正常写代码无关。
这里自愿注明来源，方便你判断代码质量与可信度。

## 更多

接口细节、反向代理、每日自动更新机制、地图投影标定方法，见 [DEVELOPMENT.md](DEVELOPMENT.md)。

## 免责声明

- 本项目与 12306、中国国家铁路集团**无任何关联**，不代表官方，也不提供购票、抢票、余票查询。
- 数据为**每天更新一次**的运行图计划时刻，非实时，仅作出行参考；实际开行以 12306 为准。
- 车次数据为公开时刻表信息，不含用户数据；抓取频率极低（每天约 1300 次请求，间隔 400ms），
  不影响 12306 正常服务。
- 如权利方认为本项目不妥，请通过仓库 Issue 联系，会**立即停止更新并删除数据**。

## License

代码 [MIT](LICENSE)；地图版权归自然资源部，使用时须标注审图号 GS(2016)1614。

## 一次抓取，两份视图

每天北京时间 06:00 触发一次抓取（Actions 里也可以手动跑），把 12306 的时刻表全量拉下来，产出两份：

| 文件 | 内容 | 去处 |
| --- | --- | --- |
| `data/app.json` | 夜宿火车自己的视图，只保留可能夜行的区间 | 本站 |
| `data/full.json` | 全量时刻表，不做任何过滤 | 推到孤儿分支 `data`，给 [车次罗盘](https://et4f.github.io/train-compass/) 用 |

`full.json` 约 3 MB，每天提交会让仓库无限膨胀，所以单独走 `data` 分支并每次 force push，仓库里永远只有一份快照。
消费方直接取 `https://raw.githubusercontent.com/et4f/night-train/data/full.json`，那边每天 09:30 同步一次，不再重复抓 12306。

时刻表按周缓存：同一周内只补新增车次（几分钟），跨周换缓存键做一次全量刷新（约 2.5 小时）。

