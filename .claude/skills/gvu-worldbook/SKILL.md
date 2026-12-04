---
name: gvu-worldbook
description: 编写、改造和排查 GlobalVarUpdate（GVU）全局世界书：设计字段，写 [GSchema_ID] 结构、[GInitVar_ID] 初始变量和 [gvu_update] 条例，配置隐藏更新块的正则与状态栏，试跑、排错、打包。只要任务涉及 GVU、全局世界书的变量或状态栏、<GlobalUpdateVariable_ID> 更新块、GSchema / GInitVar 条目，或要把 MVU 的变量、世界书改成能挂到任意角色卡上的全局世界书，就使用本 skill，即使用户没有说出“GVU”。
---

# 编写 GVU 全局世界书

GlobalVarUpdate（简称 GVU）是一个酒馆助手脚本（下称“基座”），让全局世界书在楼层变量中维护自己的数据，与角色卡的 MVU 互不干扰。基座只负责建立初始数据、解析更新块、校验并保存；与 MVU 相同，它不向提示词添加任何内容。模型看到的当前数据、更新块写法和更新规则全部来自作者写的条目，因此条目写得全不全，直接决定模型能否正确更新。

本 skill 是[作者协议](../../../docs/作者协议.md)的工作版。按下面的流程编写，写具体条目时查 `references/`；只有遇到这里没有覆盖的细节，才去读协议原文。在仓库之外使用时，协议见 <https://github.com/git-yafaya/GlobalVariableUpdate/blob/main/docs/作者协议.md>。

| 文件 | 何时查 |
| --- | --- |
| [references/example.md](references/example.md) | 要一套可照抄的完整世界书，或要看 MVU 改造前后的对照 |
| [references/recipes.md](references/recipes.md) | 做人物关系、时间与场景、物品与货币、任务、角色状态这类常见世界书 |
| [references/syntax.md](references/syntax.md) | 写 ID、结构、初始变量、更新块 |
| [references/rules.md](references/rules.md) | 写条例 |
| [references/regex-and-statusbar.md](references/regex-and-statusbar.md) | 配隐藏正则和状态栏 |
| [references/advanced.md](references/advanced.md) | 与角色卡的 MVU 共存、用 EJS 按数据加载内容、只在局部场景生效的世界书 |
| [references/testing.md](references/testing.md) | 试跑与排错 |

## 先认清与 MVU 的差别

模型和作者大多带着 MVU 的习惯来写，下表中的差别是出错的主要来源，动笔前先对照一遍：

| 方面 | MVU | GVU |
| --- | --- | --- |
| 数据位置 | `stat_data` 之下 | 楼层变量顶层，以 ID 为键，与 `stat_data` 并列 |
| 结构 | 脚本中的 zod schema | 关闭的 `[GSchema_ID]` 条目，只用 JSON 声明，不执行任何代码 |
| 初始值 | `[InitVar]` 条目，标记写在标题任意位置、不分大小写，多条合并 | 关闭的 `[GInitVar_ID]` 条目，写法与识别方式相同，多条同样合并 |
| 更新块 | `<UpdateVariable>` 内含 `<JSONPatch>` | `<GlobalUpdateVariable_ID>` 内含 `<GVUJSONPatch>`，结束标签同样带 ID |
| 可用操作 | add、replace、remove、move，另有 delta、insert，旧版还有 `_.set` | 四种标准操作，另接受 `insert`（同 add）与 `delta`（数值加减）；不支持 `_.set` |
| 越界的值 | 常用 transform 夹到范围内 | 自动取最近的边界值 |
| 类型转换 | 常用 `z.coerce` 把 `"55"` 转成数字 | 数字字符串转数值，`"true"`/`"false"` 转布尔值，数值转枚举文字；转换后仍不符即撤销，只在控制台警告 |
| 补丁解析 | JSON5，失败再用 YAML；标签不分大小写 | JSON，失败再用 YAML；标签不分大小写 |
| 字段默认值 | 每个字段可设 prefault / default | 结构不写默认值；动态枝新成员漏写的叶只补类型空值、范围下限或枚举第一项 |
| 数组 | 任意元素类型 | 只有 `str[]`；带多个字段的列表改用动态枝 `"*"` |
| 更新请求 | 可另发变量更新请求，按 `[mvu_plot]` / `[mvu_update]` 分流 | 与正文在同一次回复中完成；`[gvu_update]` 只是命名约定，基座不读取 |

## 流程

### 1. 弄清需求，只设必要的字段

先确认这本世界书做什么、面向任意角色卡还是特定角色卡。对每个候选字段回答：

1. 谁读它：条例、状态栏，还是 EJS？读到后哪种行为会改变？
2. 什么事件允许它变化，什么情况下即使被提及也保持不变？
3. 能否由其他字段可靠推出？推得出就不存。
4. 删掉它会失去什么？答不上来就不设。

静态的人物、世界设定写在普通条目中，不进变量；变量只存会在剧情中改变的当前状态，不存事件流水账。字段越多，模型每轮要读、要写的越多，出错也越多。

### 2. 确定 ID

ID 是数据的根名，由作者决定，基座不分配也不改名。只用英文小写字母、数字和下划线，以字母开头，不超过 32 个字符；建议以作者名开头以免重名，例如 `alice_relations`。保留名和其余细节见 [references/syntax.md](references/syntax.md)。模型每轮都要原样写出 ID，所以越短越不容易出错。

### 3. 先列字段表，再写条目

结构、初始变量、条例、状态栏都从同一份字段设计派生，先用一张表定下来，改动时也先改表再同步各条目。常见类型先从 [references/recipes.md](references/recipes.md) 挑最接近的方案再增删：

| 路径 | 类型与范围 | 初始值及依据 | 谁读 | 何时变化 / 何时不变 | 写法要点 |
| --- | --- | --- | --- | --- | --- |
| `/当前阶段` | `enum 初识\|熟络\|亲密` | 初识（开局默认） | 条例、状态栏 | 关系出现阶段性转折时；日常互动不变 | 默认值放第一项 |

尚未确定的创作选择（数值刻度、阶段划分、初始值）向用户确认，不要自行补上看似合理的值。

设计时绕开 GVU 的限制：

- **越界取边界**：越界的数值会被压到边界，面向任意角色卡的世界书给范围留出余量；条例中写明“始终保持在 a..b 之间”。范围必须写全上下限，不需要上限时写一个足够大的数。
- **新成员缺省值**：动态枝新成员漏写的叶只补空值、下限或枚举第一项。让合理初值对齐 `0` 或下限，把默认枚举放第一项；做不到时在条例中要求 `add` 新成员时写全该字段。
- **带字段的列表**（人物、物品、事件）用动态枝，以名字或编号作成员名；成员名不含 `.`、`[`、`]`、`/`、`~`，不以 `$` 开头。
- **有上限的短列表**用 `str[] ≤N`，条例写明写满时先 `remove` 索引 0 再追加。
- **数字列表**没有对应类型：拆成固定的叶，或用动态枝 `{"*": {"值": "num"}}`。
- **面向任意角色卡**时不在初始变量中预置 `{{char}}` 成员：旁白卡、多人卡会把旁白或世界名建成角色。动态枝保持 `{}`，等角色正式出场时再 `add`。另外，角色名含 `.`、`[`、`]` 时，`{{char}}` 展开后的成员名不合法，整个 ID 无法加载。

### 4. 写结构条目与初始变量条目

照字段表写出 `[GSchema_ID] 结构` 和（可选的）`[GInitVar_ID] 初始变量`，两者都设为关闭。类型写法、命名限制、JSON 注意事项和初始值规则见 [references/syntax.md](references/syntax.md)。

### 5. 写条例条目

条例要让模型知道当前数据、更新块格式和每个字段的维护边界，并要求模型每轮都输出更新块、先写 `<analysis>` 再写指令。不分析时，模型容易漏更新、重复结算、写错路径或越界，基座又不检查有没有分析，所以分析要求必须写进条例。字段较多时，按频率拆成常驻的日常条例和关键词触发的按需条例，按主题分组写边界，新成员建档一次写全。模板、分析要求、字段边界和组织方式、防跑偏句见 [references/rules.md](references/rules.md)。只在战斗、商店等局部场景生效的世界书，条例改用关键词触发，完整配置见 [references/advanced.md](references/advanced.md) 第三部分。

### 6. 配正则

每本世界书都需要一条隐藏更新块的正则；需要状态栏时再加两条。设置表和常见错误见 [references/regex-and-statusbar.md](references/regex-and-statusbar.md)。这里最容易漏的是：隐藏正则要同时勾选“仅影响显示”和“仅影响后端提示词”，最小深度设为 `0`。

### 7. 试跑与排错

在本地 SillyTavern 中用空白聊天跑通一轮，再交付。三步验证法和排错表见 [references/testing.md](references/testing.md)。

### 8. 打包（可选）

在 GVU 面板“GVU 包”页点击“新建包”，勾选世界书和正则，并把隐藏正则（以及状态栏正则）设为与世界书配对（只选一本世界书时自动配对），生成一个 GVU 包。只打包本世界书必需的正则，在正则名称中写明用途；世界书名称不能含 `/ ? < > \ : * | "`，也不能以点或空格结尾。

## 从 MVU 改造

把角色卡中的 MVU 变量改成 GVU 全局世界书时，按下表翻译 zod 结构。改造前后的完整对照见 [references/example.md](references/example.md) 第二部分。

| zod 写法 | GVU 写法 |
| --- | --- |
| `z.object({...})` | 枝（对象） |
| `z.record(z.string(), z.object({...}))` | 动态枝 `{"*": {...}}` |
| `z.number().int()`，带 `.min(a).max(b)` 或 clamp | `int a..b` |
| `z.number()` | `num` 或 `num a..b` |
| `z.string()`，带 `.max(n)` | `str` 或 `str ≤n` |
| `z.boolean()` | `bool` |
| `z.enum([...])` | `enum 甲\|乙\|丙` |
| `z.array(z.string())`，带 `.max(n)` | `str[]` 或 `str[] ≤n` |
| `z.array(z.object(...))` | 动态枝，以名字或编号作成员名 |
| `.prefault(x)` / `.default(x)` | 写进 `[GInitVar_ID]`；动态枝新成员的默认值无法声明，按第 3 步处理 |
| `z.coerce`、用于取边界值的 `.transform` | 无需声明，基座自动转换数字字符串并取边界值 |
| 其他 `.transform` / `z.preprocess` / `.passthrough()` | 没有对应写法，结构外的键被拒，改由条例约束模型 |

然后：

1. 定一个新 ID；把 `[InitVar]` 中要迁移的数据放进 `[GInitVar_ID]`，最外层就是本 ID 的根，不要再套 `stat_data`。
2. 条例中把 `<UpdateVariable>` / `<JSONPatch>` 换成本 ID 的标签，路径改为从本 ID 的根开始，删掉 `_.set` 的用法（`delta`、`insert` 仍能识别，但建议改为四种标准操作），当前数据改用 `{{format_message_variable::ID}}`。条目标题中的 `[mvu_update]` 一并改掉：角色卡的 MVU 采用额外模型解析时，会从主回复的请求中删去全局世界书里标题含它的条目。
3. 状态栏改为匹配 `<GlobalStatusPlaceHolderImpl_ID/>`，并从 `getVariables(...)['ID']` 读数据。
4. `registerMvuSchema`、`Mvu` 事件等脚本写法都不能用：基座不执行世界书中的任何代码。
5. 改造后仍与带 MVU 的角色卡一起使用时，按 [references/advanced.md](references/advanced.md) 第一部分处理共存，角色卡已经记录的状态不要再记一份。

## 交付给用户的格式

用户要把内容逐栏抄进 SillyTavern 的编辑器，因此每个条目按以下格式给出：标题（备忘）、启用状态（关闭 / 常驻 / 关键词）、插入位置与递归选项、内容（代码块）。每条正则给出设置表：查找正则、替换为、作用范围、“仅影响”选项、最小深度和最大深度。同一 ID 在所有条目、标签和正则中必须完全一致，交付前全文核对一次。

## 自检清单

- [ ] ID 合规且不是保留名；所有条目标题、更新块标签、正则中的 ID 一致
- [ ] `[GSchema_ID]`、`[GInitVar_ID]` 条目已关闭，标题含标记；所有条目标题不含 `[mvu_update]` 或 `[mvu_plot]`
- [ ] 结构 JSON 合法：英文双引号、无末尾逗号、无注释；范围写全上下限
- [ ] 初始变量中的路径都已在结构中声明，值的类型相符
- [ ] 条例用 `{{format_message_variable::ID}}` 列出当前数据，写明格式规则、示例块和逐字段的维护边界；路径从根开始且不含 ID
- [ ] 条例要求每轮都输出更新块，先写 `<analysis>` 再写 `<GVUJSONPatch>`，无变化时补丁写 `[]`；分析中的变化与指令一一对应
- [ ] 合理初值不是空值、下限或枚举第一项的动态枝字段，条例已要求 `add` 时写全
- [ ] 需与角色卡 MVU 共存时，条例已写明两种更新块各自独立输出、不嵌套；禁令限定在本块内，没有写成禁止输出 `<JSONPatch>` 的全局禁令；没有重复记录角色卡已有的状态
- [ ] 隐藏正则两个“仅影响”都已勾选，最小深度为 `0`，只匹配本 ID
- [ ] 配了状态栏时，两条正则都只匹配本 ID 的占位符，替换成状态栏的那条包在 ```` ```html ```` 代码块中
- [ ] 已在测试聊天中试跑一轮：无加载报错，更新块已隐藏，控制台没有意外的撤销警告

完整的最小示例（ID 为 `demo_rel`，含结构、初始变量、条例、隐藏正则和状态栏，可直接照抄）见 [references/example.md](references/example.md) 第一部分。
