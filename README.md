<div align="center">

# GlobalVarUpdate

**全局世界书变量更新**

让全局世界书拥有自己的楼层变量，与角色卡中的 MVU 互不干扰。

[English](README_en.md) · [更新公告](NOTICE.md) · [常见问题](docs/常见问题.md) · [作者协议](docs/作者协议.md) · [设计草稿](docs/设计草稿.md)

![版本](https://img.shields.io/badge/%E7%89%88%E6%9C%AC-0.8.4_%E5%BC%80%E5%8F%91%E7%89%88-4c6ef5)
![许可证](https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF%E8%AF%81-MIT-2f9e44)
![运行于](https://img.shields.io/badge/%E8%BF%90%E8%A1%8C%E4%BA%8E-SillyTavern_%2B_%E9%85%92%E9%A6%86%E5%8A%A9%E6%89%8B-868e96)

</div>

https://github.com/user-attachments/assets/eee39070-c933-4e8f-88f7-92303612ea1f

---

## 它做什么

角色卡的变量由卡内的 MVU 管理，全局世界书（不属于任何角色卡的世界书）却没有地方存放自己的状态。GlobalVarUpdate（简称 GVU）是一个酒馆助手脚本，它在楼层变量中为每本 GVU 世界书开辟一个独立的根，与 MVU 的 `stat_data` 并列：

```text
楼层变量
├─ stat_data    角色卡的 MVU 数据，GVU 不读不写
├─ demo_rel     世界书 A 的数据
├─ physio       世界书 B 的数据
└─ gvu          登记：哪些根属于 GVU
```

模型按条例在每轮回复末尾为每本世界书各写一个更新块，GVU 按结构校验后，只写入该世界书自己的根：

```xml
<GlobalUpdateVariable_demo_rel>
<GVUJSONPatch>
[
  {"op": "replace", "path": "/当前阶段", "value": "熟络"},
  {"op": "add", "path": "/角色/林晚/印象标签/-", "value": "守约"}
]
</GVUJSONPatch>
</GlobalUpdateVariable_demo_rel>
```

## 特点

- **与 MVU 互不干扰**：更新块使用独立的标签，MVU 不会读到；GVU 也不碰角色卡的 `stat_data`、`<UpdateVariable>` 和它的结构。
- **写法与 MVU 一致**：结构、初始变量、条例三类条目，分别对应 MVU 的 zod 结构、`[InitVar]` 和 `[mvu_update]`。数据随楼层回退，切换、删除回复后按正文自动重算，编辑回复后可在面板中手动重算。
- **各写各的根**：每本世界书只能写入自己的根，越界的指令由 GVU 撤销，不依赖作者自觉。
- **一个文件分发**：世界书和配对的正则可以打包成一个 GVU 包，玩家在面板中一次导入。
- **按分类开关条目**：在面板中把世界书条目归入分类，按分类一键启用或停用；分类保存在世界书里，随 GVU 包一起分发。
- **维护工具**：重新处理变量、重演楼层、重新读取初始变量、清除旧楼层变量，与 MVU 的修复按钮一一对应。
- **独立模型解析**：可另配 API 地址、KEY 和模型来更新变量，正文模型只写剧情，对应 MVU 的额外模型解析。默认关闭，在面板「模型解析」页开启；世界书的更新条例标题须含 `[gvu_update]`。
- **整理回复排版**：收到回复后先把字面的 `\n` 转为换行，让 HTML 注释和自定义标签各占一行，再结算变量。三项默认开启，可在面板「设置」页逐项关闭。
- **状态栏占位符**：每条 AI 回复末尾为每本有数据的 GVU 世界书补一个占位符，作者可用正则换成自己的状态栏。

## 安装

需要 SillyTavern 1.18.0 或以上版本与[酒馆助手](https://github.com/N0VI028/JS-Slash-Runner)。在酒馆助手中新建一个全局脚本，填入以下内容并启用：

```js
try {
  await import('https://cdn.jsdelivr.net/gh/git-yafaya/GlobalVariableUpdate@latest/dist/gvu.js');
} catch {
  await import('https://testingcf.jsdelivr.net/gh/git-yafaya/GlobalVariableUpdate@latest/dist/gvu.js');
}
```

第一个地址无法访问时，脚本自动改用第二个；两个都无法访问时，可以把仓库中 [`dist/gvu.js`](dist/gvu.js) 的全部内容直接粘贴进脚本。脚本始终加载最新发布的版本，更新可能延迟数天。想固定在某个次版本时，把地址中的 latest 改为版本号（如 0.4），此后只自动接收该版本的修复。

## 使用

点击魔法棒菜单中的「GVU 面板」打开面板：

| 页面 | 用途 |
| --- | --- |
| 变量 | 查看当前聊天中的 GVU 数据，修改最新一楼的数据，执行维护操作，清除已取消挂载的世界书留下的数据 |
| GVU 包 | 查看导入过的 GVU 包，可连同其中的世界书和正则一起删除；导入 GVU 包，正则可放在全局、当前预设或当前角色；新建包：选择世界书和正则并设好配对，生成一个 GVU 包（JSON 文件） |
| 世界书 | 列出开启的全局世界书；把条目归入分类，按分类或逐条开关条目。开关直接改动世界书本身，对使用该书的所有聊天生效 |
| 模型解析 | 开启独立模型解析，填写它使用的 API 地址、KEY 和模型；不填写时使用酒馆的主模型 |
| 结构 | 供世界书作者使用，在「设置」中打开后显示：以可视或源码方式编辑各 ID 的结构与初始变量，保存后写回世界书；也可另存到其他世界书，或以 JSON 读入、复制、导出 |
| 调试 | 在「设置」中打开后显示：检查酒馆版本、酒馆设置、世界书和 GVU 结构是否正常，列出警告与错误（刷新后仍可查看上次的记录）、最新一楼各更新块的结算情况和已挂载的 ID，可复制成报告 |
| 设置 | 选择主题，减弱动态效果，设置回复下方的数据显示和输入框上方的脚本按钮，打开结构页和调试页；在版本号旁检查更新，有新版本时可直接更新 |

输入框上方默认显示「GVU 面板」按钮；各维护操作也有按钮，默认隐藏，可在面板的「设置」页打开。

## 编写世界书

| 文档 | 内容 |
| --- | --- |
| [作者协议](docs/作者协议.md) | 需要编写哪些条目、怎么写，含完整的最小示例和自检清单 |
| [通用世界书模板](docs/通用世界书模板.md) | 可直接套用的世界书条目 |
| [通用更新块隐藏正则模板](docs/通用更新块隐藏正则模板.md) | 在界面和提示词中隐藏更新块的正则 |
| [状态栏正则模板](docs/状态栏正则模板.md) | 把占位符换成状态栏的正则 |
| [写作 skill](.claude/skills/gvu-worldbook/SKILL.md) | 供 Claude Code 等智能体按协议编写 GVU 世界书；把该文件夹复制到 `~/.claude/skills/` 即可使用 |
| [设计草稿](docs/设计草稿.md) | 运行机制与接口核实，供开发者参考 |

## 开发

```bash
npm install             # 安装依赖
npm test                # 运行测试
npm run build           # 生成 dist/gvu.js
node dev-server.mjs     # 在 127.0.0.1:8765 提供 dist/，供酒馆加载
```

调试时在酒馆助手中建一个全局脚本，内容为：

```js
await import(`http://127.0.0.1:8765/gvu.js?t=${Date.now()}`);
```

改完代码后先构建，再关闭并重新启用该脚本，即可加载新版本。安装地址读取的是仓库中的 `dist/gvu.js`，修改源码后须重新构建并一并提交。

[`video/`](video/) 是宣传片、新手教程和全功能讲解视频的 Remotion 工程，在该目录下运行：

```bash
npm install
npm run capture -- <SillyTavern 目录>  # 在临时酒馆里按两支教学视频的流程操作并截屏，不动原有数据
npm run music            # 生成配乐
npm run render:tutorial  # 渲染新手教程到 video/out/，全功能讲解用 render:features，宣传片用 render:promo
```

## 致谢

更新块格式与部分维护操作的思路参考了 [MVU（MagVarUpdate）](https://github.com/MagicalAstrogy/MagVarUpdate)。本项目为独立开发的酒馆助手脚本，与 SillyTavern、酒馆助手及 MVU 无官方从属关系。

## 许可证

[MIT](LICENSE)
