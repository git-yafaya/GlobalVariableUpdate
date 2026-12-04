# 完整示例与 MVU 改造对照

出处：作者协议第八、九、十七节。本文件中的结构、初始变量和更新块均已用当前基座的解析代码校验。

- 第一部分：一套可以直接照抄的完整世界书（ID 为 `demo_rel`），含四个条目、隐藏正则和状态栏。
- 第二部分：把一张角色卡的 MVU 变量改成 GVU 全局世界书，给出改造前后的对照和逐项说明。

## 第一部分：完整示例 `demo_rel`（关系记录）

照抄后把全部 `demo_rel` 批量替换为自己的 ID，再按需增删字段和边界。

### 1. 结构条目

- 标题（备忘）：`[GSchema_demo_rel] 结构`
- 启用状态：关闭
- 内容：

```json
{
  "当前阶段": "enum 初识|熟络|亲密",
  "角色": {
    "*": {
      "好感": "int 0..100",
      "关系": "str ≤12",
      "印象标签": "str[] ≤8"
    }
  }
}
```

### 2. 初始变量条目

- 标题（备忘）：`[GInitVar_demo_rel] 初始变量`
- 启用状态：关闭
- 内容：

```json
{
  "当前阶段": "初识",
  "角色": {
    "{{char}}": {
      "好感": 20,
      "关系": "萍水相逢",
      "印象标签": ["初次见面"]
    }
  }
}
```

面向任意角色卡时，把 `"角色"` 改为 `{}`，由条例在角色首次正式出场时 `add`：旁白卡、多人卡会把旁白或世界名当成 `{{char}}` 建档，角色名含 `.`、`[`、`]` 时整个 ID 无法加载。

### 3. 条例条目

- 标题（备忘）：`[gvu_update] 更新条例`
- 启用状态：常驻（蓝灯）；插入位置 `@D` 深度 1；勾选“防止进一步递归”
- 内容：

```text
当前关系数据：
{{format_message_variable::demo_rel}}

正文写完后，每轮都在回复最末尾输出一次 <GlobalUpdateVariable_demo_rel> 块，只写本轮真实发生变动的路径；无变动时 GVUJSONPatch 写 []。绝不输出任何状态栏 HTML 或假面板。

输出格式：
本块内只使用 add、replace、remove、move 四种操作，不使用 _.set 等命令写法：
- path 从数据的根开始，不包含 demo_rel，例如 /当前阶段。
- 路径已存在且改值用 replace；路径尚不存在或向数组末尾追加 /- 用 add；删除角色或数组元素用 remove。
- 角色名作为对象键时不得包含 / . [ ] 字符。

<GlobalUpdateVariable_demo_rel>
<analysis>
简要写清本轮实际变动及对应路径
</analysis>
<GVUJSONPatch>
[
  {"op":"replace","path":"/当前阶段","value":"熟络"}
]
</GVUJSONPatch>
</GlobalUpdateVariable_demo_rel>

字段维护边界：
- /当前阶段：只能取 初识、熟络、亲密 之一，仅在双方关系发生阶段性转折时修改。
- /角色/{角色名}：有名字明确的重要角色首次正式出场时用 add 新建，一次写全 好感、关系、印象标签；只被提及的不建。
- /角色/{角色名}/好感：随本轮互动增减 1～5 点，始终保持在 0..100 之间。
- /角色/{角色名}/关系：不超过 12 字的简短称谓或定位，有明显转变时才更新。
- /角色/{角色名}/印象标签：有值得记住的新印象时追加到末尾；已满 8 项时先 remove 索引 0 再追加。
```

### 4. 隐藏更新块的正则

| 设置项 | 取值 |
| --- | --- |
| 脚本名称 | `demo_rel 隐藏更新块` |
| 查找正则 | `/<GlobalUpdateVariable_demo_rel>(?:(?!<GlobalUpdateVariable_demo_rel>)[\s\S])*?<\/GlobalUpdateVariable_demo_rel>/g` |
| 替换为 | 留空 |
| 作用范围 | 仅勾选“AI 输出” |
| 表层替换 | 同时勾选“仅影响显示”和“仅影响后端提示词”；不勾选“在编辑时运行” |
| 最小深度 | `0`（最大深度留空） |

### 5. 状态栏（可选）

第一条正则把占位符换成状态栏：

| 设置项 | 取值 |
| --- | --- |
| 脚本名称 | `demo_rel 状态栏` |
| 查找正则 | `<GlobalStatusPlaceHolderImpl_demo_rel/>` |
| 替换为 | 下方整段，含首尾的 ```` ```html ```` 与 ```` ``` ```` |
| 作用范围 | 仅勾选“AI 输出” |
| 表层替换 | 只勾选“仅影响显示” |

第二条正则对模型隐藏占位符：查找正则相同，替换为留空，作用范围仅“AI 输出”，表层替换只勾选“仅影响后端提示词”，最大深度留空。

````markdown
```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<style>
:root{--bg:#f8f8fa;--border:#e2e2e8;--text:#222;--muted:#6c6c75}
@media (prefers-color-scheme:dark){:root{--bg:#1f2024;--border:#34363e;--text:#ececf0;--muted:#9a9aa6}}
body{margin:0;font:13px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif;color:var(--text);background:transparent}
.card{background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin-top:6px}
.stage{color:var(--muted)}
.role{border-top:1px dashed var(--border);margin-top:6px;padding-top:6px}
.name{font-weight:600}
.tags{color:var(--muted)}
</style>
</head>
<body>
<div class="card" id="box"></div>
<script>
(function () {
  const ID = 'demo_rel';
  const box = document.getElementById('box');
  let data = null;
  try {
    data = getVariables({ type: 'message', message_id: getCurrentMessageId() })[ID] || null;
  } catch (error) {
    console.error('[' + ID + '] 读取 GVU 数据失败', error);
  }
  if (!data) { box.textContent = '暂无数据'; return; }
  const line = (className, text) => {
    const element = document.createElement('div');
    element.className = className;
    element.textContent = text;
    return element;
  };
  box.append(line('stage', '阶段：' + data.当前阶段));
  for (const [name, role] of Object.entries(data.角色 || {})) {
    const block = document.createElement('div');
    block.className = 'role';
    block.append(
      line('name', name + ' · ' + role.关系 + ' · 好感 ' + role.好感),
      line('tags', role.印象标签.join('、') || '暂无印象')
    );
    box.append(block);
  }
})();
</script>
</body>
</html>
```
````

文字一律用 `textContent` 写入，不拼进 `innerHTML`：角色名、标签由模型生成，可能含尖括号。

### 6. 试跑时应看到

1. 打开空白聊天，GVU 面板“变量”页能看到 `demo_rel`，数据与初始变量一致（`{{char}}` 已展开）。
2. 发送一轮后，回复中看不到更新块，末尾出现状态栏；“变量”页中的值按更新块变化。
3. 面板“调试”页和控制台都没有 `[GVU]` 开头的撤销警告。有警告时按 testing.md 的排错表处理。

## 第二部分：从 MVU 改造

场景：一张角色卡用 MVU 维护时间、天气、玲奈的好感度和着装、背包。现在要把这套变量做成 GVU 全局世界书，挂到任意角色卡上使用。新 ID 定为 `demo_life`。

### 改造前（MVU，节选）

角色卡脚本中的 zod 结构：

```js
const Schema = z.object({
  世界: z.object({
    时间: z.string().prefault('2024-04-01 08:00'),
    天气: z.enum(['晴', '多云', '雨', '雪']).prefault('晴'),
  }),
  玲奈: z.object({
    好感度: z.coerce.number().transform(value => _.clamp(value, 0, 100)).prefault(20),
    着装: z.array(z.string()).prefault([]),
  }),
  背包: z.record(
    z.string(),
    z.object({
      数量: z.coerce.number().prefault(1),
      描述: z.string().prefault(''),
    }),
  ).prefault({}),
});
```

`[InitVar] 初始变量` 条目：

```yaml
世界:
  时间: "2024-04-01 08:00"
  天气: 晴
玲奈:
  好感度: 20
  着装: [校服, 外套]
背包: {}
```

`[mvu_update] 变量更新规则` 条目：

```text
当前变量：
{{format_message_variable::stat_data}}

变量更新规则：
- 世界.时间：按正文实际经过的时间推进。
- 玲奈.好感度：随互动增减 1～5 点。
- 背包：获得物品时新增，用完时删除。

输出格式：
<UpdateVariable>
<Analysis>
...
</Analysis>
<JSONPatch>
[
  { "op": "replace", "path": "/玲奈/好感度", "value": 22 }
]
</JSONPatch>
</UpdateVariable>
```

### 改造后（GVU）

`[GSchema_demo_life] 结构`（关闭）：

```json
{
  "世界": {
    "时间": "str ≤16",
    "天气": "enum 晴|多云|雨|雪"
  },
  "角色": {
    "*": {
      "好感度": "int 0..100",
      "着装": "str[] ≤8"
    }
  },
  "背包": {
    "*": {
      "数量": "int 0..9999",
      "描述": "str ≤30"
    }
  }
}
```

`[GInitVar_demo_life] 初始变量`（关闭）：

```json
{
  "世界": {
    "时间": "2024-04-01 08:00",
    "天气": "晴"
  },
  "角色": {},
  "背包": {}
}
```

`[gvu_update] 更新条例`（常驻，`@D` 深度 1，防止进一步递归）：

```text
当前数据：
{{format_message_variable::demo_life}}

正文写完后，每轮都在回复最末尾输出一次 <GlobalUpdateVariable_demo_life> 块，只写本轮真实发生变动的路径；无变动时 GVUJSONPatch 写 []。绝不输出任何状态栏 HTML 或假面板。

输出格式：
本块内只使用 add、replace、remove、move 四种操作，不使用 _.set 等命令写法：
- path 从数据的根开始，不包含 demo_life，例如 /世界/时间。
- 路径已存在且改值用 replace；路径尚不存在或向数组末尾追加 /- 用 add；删除成员或数组元素用 remove。
- 角色名、物品名作为对象键时不得包含 / . [ ] 字符。

<GlobalUpdateVariable_demo_life>
<analysis>
简要写清本轮实际变动及对应路径
</analysis>
<GVUJSONPatch>
[
  {"op":"replace","path":"/世界/时间","value":"2024-04-01 08:30"}
]
</GVUJSONPatch>
</GlobalUpdateVariable_demo_life>

字段维护边界：
- /世界/时间：格式固定为 YYYY-MM-DD HH:MM，按正文实际经过的时间推进。
- /世界/天气：只在正文描写了天气变化时修改。
- /角色/{角色名}：有名字明确的角色首次正式出场时用 add 新建，一次写全 好感度、着装；好感度初始为 20。
- /角色/{角色名}/好感度：随本轮互动增减 1～5 点，始终保持在 0..100 之间。
- /角色/{角色名}/着装：当前穿戴的衣物，每项一件；穿上时追加，脱下时按索引 remove。
- /背包/{物品名}：物品到手时用 add 写全 数量、描述，数量至少为 1；数量变化时 replace /背包/{物品名}/数量；用完时 remove 整个物品。
```

再配一条隐藏 `<GlobalUpdateVariable_demo_life>` 的正则（写法同第一部分第 4 步）。

### 逐项说明

| 改造前 | 改造后 | 原因 |
| --- | --- | --- |
| 数据在 `stat_data` 下 | 数据在 `demo_life` 下，初始变量最外层就是根 | GVU 每个 ID 是楼层变量的顶层键，不再套 `stat_data` |
| 固定枝 `玲奈` | 动态枝 `角色.*` | 全局世界书面向任意角色卡，角色出场时才建档；只配这张卡用时可保留固定枝 `"玲奈"` 并在初始变量中预置 |
| `z.coerce` + `_.clamp` | `int 0..100` | 基座自动把数字字符串转为数值，越界取边界，不必声明 |
| `z.coerce.number()`（数量） | `int 0..9999` | 范围须写全上下限，不需要上限时写一个足够大的数 |
| `z.string()`（时间、描述） | `str ≤16`、`str ≤30` | 加长度上限，防止模型写成长句 |
| 成员的 `.prefault(20)`、`.prefault(1)` | 条例写明“好感度初始为 20”“数量至少为 1” | 结构不写默认值；新成员漏写的叶只补 `0` 或下限，合理初值不是 `0` 的字段要求 `add` 时写全 |
| `{{format_message_variable::stat_data}}` | `{{format_message_variable::demo_life}}` | 当前数据按 ID 读取 |
| `<UpdateVariable>` / `<JSONPatch>` | `<GlobalUpdateVariable_demo_life>` / `<GVUJSONPatch>` | 与角色卡的 MVU 各读各的标签，互不干扰 |
| 路径 `/玲奈/好感度` | 路径 `/角色/玲奈/好感度` | 路径从本 ID 的根开始，不含 ID |
| 标题 `[mvu_update]` | 标题 `[gvu_update]` | 角色卡的 MVU 采用额外模型解析时，会从主回复的请求中删去全局世界书里标题含 `[mvu_update]` 的条目 |
| 角色卡脚本 `registerMvuSchema` | 关闭的 `[GSchema_demo_life]` 条目 | 基座不执行世界书中的任何代码，结构只用 JSON 声明 |
| 状态栏匹配 `<StatusPlaceHolderImpl/>` | 匹配 `<GlobalStatusPlaceHolderImpl_demo_life/>`，从 `getVariables(...)['demo_life']` 读数据 | 每本 GVU 世界书有自己的占位符 |

改造时容易漏掉的三处：

1. 条例中的旧路径（`/玲奈/...`）没有全部改成新路径，模型照旧写，基座按“路径不在结构中”撤销。
2. 初始变量照搬了 `stat_data:` 这一层，整本世界书因路径不在结构中而不加载。
3. 仍与带 MVU 的角色卡一起使用时，条例中没有写明两种更新块并列输出，模型把 GVU 指令写进 `<JSONPatch>`。共存写法见 advanced.md。
