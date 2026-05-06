# Reader

一个面向大日志文件和结构化文件的 VS Code 阅读器扩展。当前已实现日志模式，后续会逐步加入表格模式。

## 当前功能

- 通过命令面板 `Reader: Open File` 打开一个空阅读器，再从顶部选择文件。
- 在资源管理器或编辑器标题右键菜单中用 Reader 打开任意文件，包括 `.log`、`.log.1` 这类轮转日志。
- 已加入文件类型分派：日志文件进入日志模式，`csv/tsv/xlsx` 进入表格预览模式，`xls` 暂时进入表格占位。
- 表格预览支持 CSV/TSV/XLSX 表头识别、工作表切换、虚拟滚动、内容搜索和高亮。
- 默认把 `xlsx/xls` 关联到 Reader 自定义编辑器，避免 VS Code 文本编辑器无法显示二进制文件。
- 支持同一份日志多开多个阅读器面板，方便对比不同时间段。
- 使用文件流读取日志，不依赖 VS Code 普通文本编辑器打开整份文件。
- 支持多种常见日志格式，包括 `[时间]-[级别] 内容`、`时间 级别 内容`、`级别 时间 内容`、glog 的 `I0428 00:00:00.123456 file.cpp:10] 内容`、逗号毫秒、斜杠日期、无级别时间行等。
- 按时间范围过滤，支持完整时间戳，也支持 `10`、`10:34` 这类模糊时间输入。
- 用包含/排除标签过滤日志：包含标签任意命中即可显示，排除标签任意命中则隐藏。
- 标签支持新增、删除、双击编辑，并在变更后自动刷新显示结果。
- 标签工具栏支持展开/收起。
- 内容搜索支持高亮、自动跳转、上一个/下一个命中，并可用 `Cmd/Ctrl+F` 聚焦。
- 内容搜索会区分普通命中和当前跳转到的命中。
- 日志行内的 JSON 片段会自动收起成可点击标记，点击后可用弹窗或右侧面板查看缩进后的 JSON 并复制。
- 多行 XML 日志会自动折叠成可展开块，避免大段 XML 占满列表。
- 支持按来源后缀折叠连续日志，例如连续多条 `(task_handler.h:361)` 可合并成一个可展开块。
- 右键日志行时可以把当前选中文本直接填入顶部搜索框。
- 支持命令 `Reader: Format JSON String`：从选中文本或剪贴板中提取 `JSON String: {...}` 这类内容，并打开格式化后的临时 JSON 文档。
- 支持右键钉住日志行，被钉住的行会高亮，并在右侧列表中按行号记录，点击可直接跳转。
- 可在设置中切换阅读/编辑模式、调整日志字体大小、打开自动换行，并配置 `INFO`、`WARNING/WARN`、`ERROR/FATAL` 的颜色提醒方式。
- Webview 侧使用虚拟滚动渲染，避免一次性创建大量 DOM 节点。

## 开发

```bash
npm install
npm run compile
```

在 VS Code 中按 `F5` 启动 Extension Development Host，然后执行 `Reader: Open File`。

也可以像 BTreeTool 一样把当前仓库链接成 VS Code 本地开发扩展：

```bash
npm run dev:link
```

第一次链接后重启 VS Code。后续修改代码后执行：

```bash
npm run dev:refresh
```

然后在 VS Code 里执行 `Developer: Reload Window`，即可验证新功能。

## 配置

- `reader.maxRows`：一次过滤最多显示的匹配行数，默认 `200000`。
- `reader.readChunkSize`：文件流读取块大小，默认 `1048576` 字节。
- `reader.jsonViewMode`：日志行内 JSON 的查看方式，`modal` 为弹窗，`side` 为右侧面板。
- `reader.foldedSearchMode`：搜索命中折叠日志内容时的处理方式，`skip` 跳过，`expand` 临时展开并逐个命中，`block` 不展开且整块算一次命中。
- `reader.sourceInfoMode`：来源信息显示方式，`show` 默认显示在日志行中，`hide` 从日志行中隐藏并在右键菜单顶部显示。
- `reader.mergeSameSourceThreshold`：连续同来源日志折叠阈值，`0` 关闭；非 `0` 时，连续同来源行数达到该值就折叠。

旧的 `logReader.maxRows` 和 `logReader.readChunkSize` 仍会被读取，但后续统一使用 `reader.*`。

### 默认打开方式

Reader 默认接管 `*.xlsx` 和 `*.xls`。如果某个工作区想指定哪些文件默认用 Reader，哪些用 VS Code 自带编辑器，可以在工作区根目录创建 `.reader.json`：

```json
{
  "defaultEditors": {
    "*.xlsx": "reader",
    "*.xls": "reader",
    "*.csv": "reader"
  }
}
```

也可以用列表写法：

```json
{
  "reader": ["*.xlsx", "*.csv"],
  "vscode": ["*.txt"]
}
```

保存后扩展会自动同步到 VS Code 的 `workbench.editorAssociations`。也可以手动执行 `Reader: Apply Editor Config`。
