'use strict';
// For the dashboard's system status, error and receipt fields only. Do not run
// this over chat text, prompts, filenames, task titles, comments or the DOM.
(() => {
 const messages=new Map([
  ["专用连接的会话绑定已变化或不可读，请核对绑定并重启连接和协作中心。","The connector’s chat bindings changed or could not be read. Check them, then restart the connector and the hub."],
  ["准备任务期间专用连接能力已变化，未投递。请核对连接后再试。","The connector’s capabilities changed during setup. Nothing was sent. Check the connection before trying again."],
  ["Codex 工作区回执包含重复字段或结构异常，已拒收。请核对原回复，未重发。","The Codex workspace reply had duplicate fields or an invalid structure. The hub rejected it. Check the original reply. Nothing was resent."],
  ["请通过补料入口指定原任务。","Use Add material and retry on the original task."],
  ["请从补料入口指定任务。","Use Add material and retry to choose a task."],
  ["请核对原任务、补料参数和本次请求编号。","Check the original task, supplemental materials and request ID."],
  ["请确认原单和所属流程。交叉评审、生图和异常流程暂不支持原单补料。","Check the task and parent run. Cross-reviews, image generation and damaged runs cannot accept supplements."],
  ["补料历史异常，不能降级或复用原轮次。","Invalid supplement history. Keep the verification level and use a new attempt."],
  ["请只移除该成员已收到的材料，新增材料须使用不同的编号。","Remove only files already attached for this member. Use different IDs for new files."],
  ["请补充说明或新材料，不能仅移除原材料。","Add a note or a new file when excluding original attachments."],
  ["原上下文与补充说明合计超过 260,000 个 UTF-16 码元。","The original context and notes exceed 260,000 UTF-16 units in total."],
  ["仅支持在明确报告材料不全的原任务上补料。","Use the original task that reported missing material."],
  ["请检查原图授权和全文校验模式，不能降级。","Check original image consent and keep the required full text verification level."],
  ["任务记录过长，未重发。","The task record is too long. Nothing was resent."],
  ["无法核验补充材料，未投递。","Supplemental material could not be verified. Nothing was sent."],
  ["补充说明格式不正确或超过 12000 字。","The note is invalid or exceeds 12000 characters."],
  ["看图连接未就绪或未明确授权原图。","Check image support and consent to send originals."],
  ["新增图片请明确授权发送原图。","Approve sending the original images you just added."],
  ["仅新增图片时可授权原图。","Authorize original images only when adding new images."],
  ["普通补料仅支持文本和图片，其他格式请用工作区原件。","Add text or images as shared files. Use workspace originals for other formats."],
  ["成员工作区连接尚未就绪，未派发。","The member’s workspace connection is unavailable. Nothing was sent."],
  ["原件未通过投递前检查。","An original failed validation before delivery."],
  ["请确认全文校验模式。","Choose a valid full text verification mode."],
  ["请明确选择是否要求全文核验。","Specify whether to verify full text."],
  ["全文校验参数无效。","Invalid full text verification setting."],
  ["全文校验需要已选的文本附件。图片、生图及评审不适用。","Select text attachments for verification. Images, image generation and reviews are unsupported."],
  ["全文校验需要文本附件，不能用于评审或生图。","Select text attachments. Reviews and image generation cannot use full text verification."],
  ["全文校验最多接收 6 份不重复的材料。","Select up to 6 different files for verification."],
  ["全文校验仅支持 UTF-8 文本。请提供文字版，未派发。","Verification requires UTF-8 text. Provide a text version. Nothing was sent."],
  ["全文材料合计超过 260,000 个 UTF-16 码元。请拆分后提交。","Full text exceeds 260,000 UTF-16 units in total. Split the files before sending."],
  ["全文材料为空白，未派发。","The text attachment is blank. Nothing was sent."],
  ["全文校验至少需要一份可核验的文本附件。","Select at least one supported text attachment for verification."],
  ["全文校验、原图与工作区补料不支持恢复文字回执。","Text-only recovery is unavailable for verification, original images and workspace supplements."],
  ["缺少完整的全文阅读凭据，未记为完成。","Full text delivery evidence is incomplete. The task was not marked complete."],
  ["完整正文加文件标题超过 260,000 个 UTF-16 码元。请拆分材料。","The text and file headings exceed 260,000 UTF-16 units. Split the material."],
  ["整文投递超出连接容量。大文件连同标题与上下文最多 260,000 个 UTF-16 码元，请拆分材料。","The connector supports up to 260,000 UTF-16 units including headings and context for large files. Split the material."],
  ["成员不支持全文校验。","This member cannot verify full text delivery."],
  ["全文校验请选 1 至 6 份 UTF-8 文本。","Select 1 to 6 UTF-8 text files for verification."],
  ["全文校验需要至少一份非空文本附件或工作区原件。","Select at least one nonempty text attachment or workspace original."],
  ["上下文无效或超过 260,000 个 UTF-16 码元。","The context is invalid or exceeds 260,000 UTF-16 units."],
  ["附件合计超过 260,000 个 UTF-16 码元。请拆分材料。","Attachments exceed 260,000 UTF-16 units in total. Split the material."],
  ["工作区原件超过整文投递预算，未派发。请拆分材料。","Workspace originals exceed the delivery limit. Split the files. Nothing was sent."],
  ["专用连接未就绪或不支持 full-v1 整文校验，未派发。请检查连接后重试。","The connector is unavailable or lacks full-v1 support. Check the connection. Nothing was sent."],
  ["原生生图无法校验全文。请先单独提交文字阅读任务。","Native image generation cannot verify full text. Send a separate reading task first."],
  ["无法完整封装材料，未派发。请拆分后重试。","Unable to package the complete material. Split the files. Nothing was sent."],
  ["整文材料、轮次绑定或投递回执无法核验。未接收成果，请核对原件。","Could not verify full text, attempt binding or delivery receipt. Check the originals. Results were rejected."],
  ["工作区原件准备失败，无法核验完整内容。请重新选择，未派发。","Could not prepare workspace originals for verification. Select them again. Nothing was sent."],
  ['Codex 本轮输入过长或已触发上下文压缩，请拆分材料后再试。未自动重发。','Codex reached its input limit or started summarizing context. Split the material. Nothing was resent.'],
  ['Codex 客户端不支持本轮工具，请更新本地 CLI 后再试。未自动重发。','The Codex client does not support these tools. Update the CLI. Nothing was resent.'],
  ['Codex 本轮工作区原文读取失败，请检查文件和权限。未自动重发。','Codex could not read the original. Check the file and permissions. Nothing was resent.'],
  ['原文材料、绑定或回执未通过校验，已拒收。请核对专用连接和原件，未重发。','Could not verify the full input, binding or receipt. Check the connector and original. Nothing was resent.'],
  ['当前专用连接不支持长材料，未投递。请升级连接并重启 Antigravity。','Your connector cannot deliver long inputs. Update the connector and restart Antigravity. Nothing was sent.'],
  ['材料合计超过 96,000 个 UTF-16 单位，未投递。请拆分或用工作区原件。','Attachments exceed 96,000 UTF-16 units. Split the text or use workspace originals. Nothing was sent.'],
  ['普通材料超过 96,000 个 UTF-16 单位，未投递。请拆分材料或用工作区原件。','Regular attachments exceed 96,000 UTF-16 units. Split the text or use workspace originals. Nothing was sent.'],
  ['本轮协作记录超过 240,000 个 UTF-16 单位，未投递。请拆分任务。','Discussion history exceeds 240,000 UTF-16 units. Split the task. Nothing was sent.'],
  ['本轮上下文超过 260,000 个 UTF-16 单位，未投递。请检查项目记忆、决策和标注，或拆分任务。','The input exceeds 260,000 UTF-16 units. Review memory, decisions and annotations or split the task. Nothing was sent.'],
  ['图片标注过长，请减少本轮图片后再派发。','Annotations are too long. Select fewer images before sending.'],
  ['回复包含重复字段，已拒收。请核对原回复，未重发。','The reply contains duplicate fields and was rejected. Check the original. Nothing was resent.'],
  ['回复写入期间文件被替换或已写内容发生变化，已拒收。请核对原件，未重发。','The reply file or its earlier contents changed during writing. Check the original. Nothing was resent.'],
  ['材料无效或超过 96,000 个 UTF-16 单位，未投递。请拆分或用工作区原件。','The material is invalid or exceeds 96,000 UTF-16 units. Split the text or use workspace originals. Nothing was sent.'],
  // Antigravity connection, receipts and delivery
  ['议题或分工无效，未投递。','Invalid topic or assignment. Nothing was sent.'],
  ['参考或全局规则过长，未投递。','References or global rules are too long. Nothing was sent.'],
  ['人设预设太长。','The persona preset is too long.'],
  ['最多选择六份材料。','Select up to six attachments.'],
  ['材料超出单轮限制。','The attachments exceed the limit for one round.'],
  ['材料超出文字任务范围，未投递。','These attachments exceed the text task limit. Nothing was sent.'],
  ['材料超出兼容连接容量，未投递。请减少材料、缩短分工或升级专用连接。','These materials exceed the older connector’s capacity. Reduce the attachments, shorten the assignment or update the connector. Nothing was sent.'],
  ['Antigravity 专用连接已暂停。','The Antigravity connector is paused.'],
  ['请打开 Antigravity 并等待专用连接。','Open Antigravity and wait for the connector.'],
  ['专用连接版本不一致，请检查原版安装。','Connector version mismatch. Check the original installation.'],
  ['未收到最新心跳，请检查 Antigravity 是否运行。','No recent heartbeat. Check that Antigravity is running.'],
  ['固定项目或会话绑定不匹配，未投递。','The linked project or chat does not match. Nothing was sent.'],
  ['未连接 Antigravity，请检查专用连接安装与登录状态。','Antigravity is offline. Check the connector installation and sign-in.'],
  ['请选择 Claude 或 Gemini。','Choose Claude or Gemini.'],
  ['该助手正在处理另一项任务。','This assistant is busy with another task.'],
  ['已停止等待，未重发。','Stopped waiting. No retry was sent.'],
  ['图片连接未就绪，没有改发纯文字。','Image support is unavailable. No text-only request was sent.'],
  ['工作区原件连接尚未就绪，请核对专用连接版本并重启 Antigravity。未派发。','Workspace transfer is unavailable. Check the connector version and restart Antigravity. Nothing was sent.'],
  ['原生生图连接不可用，未改发普通任务。','Native image generation is unavailable. No fallback task was sent.'],
  ['准备独立投递','Preparing an independent request'],
  ['图片副本格式不支持。','Unsupported image copy format.'],
  ['图片副本校验失败，已停止派发。','The image copy failed verification. Sending stopped.'],
  ['工作区连接已离线或变化，未投递。','The workspace connector went offline or changed. Nothing was sent.'],
  ['等待专用连接投递','Waiting for the connector to send the task'],
  ['专用连接已停止或暂停，未重发。','The connector stopped or paused. No retry was sent.'],
  ['投递回执格式异常，已拒收。','Rejected a malformed delivery receipt.'],
  ['专用连接已达 10 分钟 12 次投递上限，请稍后再试。','The connector reached its limit of 12 sends per 10 minutes. Try again later.'],
  ['投递未获确认，请核对 Antigravity 登录状态、模型和回执。','Delivery was not confirmed. Check the Antigravity sign-in, model and receipt.'],
  ['专用会话或投递回执不匹配，已拒收。','The dedicated chat or delivery receipt did not match. The receipt was rejected.'],
  ['专用连接未确认图片邀请，请核对本轮回执。','The connector did not confirm the image request. Check the receipt for this round.'],
  ['图片邀请回执与任务不符。','The image request receipt does not match the task.'],
  ['已请求 Gemini 调用 Nano Banana，等待原图','Asked Gemini to use Nano Banana. Waiting for the original image'],
  ['已投递，等待独立回复','Sent. Waiting for an independent reply'],
  ['回复轮次校验失败，已拒收。','The reply did not match this round and was rejected.'],
  ['回复材料校验失败，已拒收。','The reply failed the attachment check and was rejected.'],
  ['回复格式校验失败，已拒收。','The reply format was invalid and the reply was rejected.'],
  ['回复文件无法读取或 JSON 格式无效，已拒收。请检查原件，未自动重发。','The reply file was unreadable or contained invalid JSON. The reply was rejected. Check the original file. No automatic retry was sent.'],
  ['回复格式、轮次或材料校验失败，已拒收。','The reply failed format, round or attachment checks and was rejected.'],
  ['成员报告【材料不全】，已拒收。请核对原文和原回复，未重发。','The member reported missing material. The reply was rejected. Check the original input and reply. Nothing was resent.'],
  ['代搜关键词未通过校验，未发出。请改为单行 2–100 字公开关键词或跳过此次代搜。分工和原回复已保留。','The query was blocked before sending. Use 2–100 characters of public terms on one line or skip this search. Assignments and replies are saved.'],
  ['请使用 2–100 字的单行公开关键词，不要包含个人信息、凭据、路径、文件名、网址或指令。','Use 2–100 characters of public search terms on one line. Omit personal data, credentials, paths, filenames, URLs and commands.'],
  ['检索已取消。','Search cancelled.'],
  ['检索超时，未自动重试。','Search timed out. No automatic retry.'],
  ['未找到可核验的 HTTPS 搜索摘要。请检查关键词或改用指定网页。','No verifiable HTTPS results. Check the query or specify a public page.'],
  ['检索响应格式不符，未当作搜索结果使用。','Invalid response. No search results accepted.'],
  ['检索服务地址未通过公网校验，已拒绝连接。','The search host failed public address validation. Connection refused.'],
  ['检索服务拒绝了请求，请检查访问条件或密钥。','The service rejected the search. Check access and credentials.'],
  ['检索服务已限流，请稍后再试。未自动重试。','Search rate limited. Try later. No automatic retry.'],
  ['请核对 AI_HUB_TAVILY_KEY 的格式。','Check the format of AI_HUB_TAVILY_KEY.'],
  ['无法安全连接检索服务，请检查网络或证书。','Could not connect securely. Check the network and certificate.'],
  ['关键词搜索失败。','Search failed.'],
  ['未收到有效正文。','No valid response text was received.'],
  ['未确认参考图已查看，请核实本轮生图。','Reference image viewing was not confirmed. Check the generated image.'],
  ['未报告原生生图调用，请核对固定会话。','No native image tool call was reported. Check the linked chat.'],
  ['已收到工具回复，正在核对本轮原图','Tool response received. Verifying the original image'],
  ['Antigravity 原生生图','Antigravity native image generation'],
  ['本轮仅收到文字，未收到成果原件。','Only text arrived this round. No output files were received.'],
  ['未收到投递回执，请先核对专用聊天，未自动重发。','No delivery receipt arrived. Check the dedicated chat first. No automatic retry was sent.'],
  ['等待 Antigravity 超时，已停止接收，未自动重发。','Antigravity timed out. Stopped accepting replies. No automatic retry was sent.'],
  ['专用连接无法安全读写本次回执，请核对投递状态，未自动重发。','The connector could not safely access this receipt. Check delivery. No automatic retry was sent.'],
  // Codex
  ['Codex 图片缺失或无法读取，请重新加入文件中心。','The Codex image is missing or unreadable. Add it to Shared files again.'],
  ['本机客户端可用，登录状态在发起时核验','Local client available. Sign-in will be checked when a task starts.'],
  ['暂未找到 codex.exe，后台会自动重新查找。若持续离线，请检查 Codex 安装。','Looking for codex.exe. If it stays offline, check the Codex installation.'],
  ['连接临时只读会话','Opening a temporary read-only session'],
  ['正在独立作答','Preparing an independent reply'],
  ['Codex 无法接收本轮图片，请检查图片格式和本地 CLI 版本。','Codex could not receive the images. Check their format and your local CLI version.'],
  ['Codex 等待超时。核对网络与账号后可单独重试。','Codex timed out. Check the network and account before retrying this member.'],
  ['Codex 暂时达到用量限制，请稍后重试。','Codex reached a usage limit. Try again later.'],
  ['无法确保只读隔离，本次 Codex 执行已停止。','Stopped Codex because read-only isolation could not be guaranteed.'],
  ['Codex 会话未完成，请检查桌面端登录、网络和本地 CLI 版本。','The Codex session did not finish. Check desktop sign-in, network and local CLI version.'],
  // Shared files and images
  ['文件类型与内容不符，或文件已损坏。','The file is damaged or its contents do not match the file type.'],
  ['共享文件读写失败，请检查目录权限和磁盘空间。','Could not access shared files. Check folder permissions and disk space.'],
  ['共享文件路径异常，拒绝访问。','Access denied because the shared file path is invalid.'],
  ['文件不存在或已移除。','File not found or removed.'],
  ['共享文件大小与登记信息不符。','The shared file size differs from its recorded size.'],
  ['文件内容在读取期间发生变化。','The file changed while being read.'],
  ['文件名无效，请仅使用不含路径的普通文件名。','Use a plain filename without a path.'],
  ['不支持该文件格式。请选用文本、PNG、JPEG、WebP、GLB、PDF 或 ZIP。','Unsupported format. Choose text, PNG, JPEG, WebP, GLB, PDF or ZIP.'],
  ['图片尺寸无效或过大，请将长边控制在 16384 像素内，总像素不超过 6400 万。','Invalid or oversized image. Keep the longest side within 16,384 pixels and the total within 64 megapixels.'],
  ['请选择非空的 PNG 文件。','Select a nonempty PNG.'],
  ['单个文件不能超过 20 MiB。','Each file must be 20 MiB or smaller.'],
  ['文件中的 JSON 格式无效。','The file contains invalid JSON.'],
  ['文本文件必须使用 UTF-8 编码。','Text files must use UTF-8.'],
  ['文本中包含二进制数据或控制字符。','The text contains binary data or control characters.'],
  ['文件编号无效。','Invalid file ID.'],
  ['文件登记信息无效。','Invalid file record.'],
  ['请上传非空文件。','Upload a nonempty file.'],
  ['文件来源无效。','Invalid file source.'],
  ['文件来源或任务编号无效。','Invalid file source or task ID.'],
  ['共享文件占用已达 512 MiB 上限，包含已移除但仍保留的文件。','Shared files have reached the 512 MiB limit, including removed files still retained on disk.'],
  ['文件编号冲突，请重试。','File ID conflict. Try again.'],
  ['共享文件校验失败，已停止读取。','The shared file failed verification. Reading stopped.'],
  ['一次最多选择 128 个共享文件。','Select up to 128 shared files at a time.'],
  // Tool preferences
  ['请提供开关和最多 500 字的全局规则。','Set the toggle and enter up to 500 characters of global rules.'],
  ['未配置','Not configured'],
  ['连接离线','Connector offline'],
  ['已接通生图通道。具体工具和额度以本轮返回为准。','Image generation is connected. The actual tool and availability depend on the response.'],
  ['临时只读会话仅支持看图和文本交付，未接入 ImageGen。','The temporary read-only session can view images and return text. ImageGen is unavailable.'],
  ['本连接支持评审，未接入生图。','This connector supports reviews. Image generation is unavailable.'],
  ['生图连接未就绪，请重启已升级的专用连接。','Image generation is offline. Restart the upgraded connector.'],
  ['全局规则文件异常。','The global rules file is invalid.'],
  ['不支持此工具模式。','Unsupported tool mode.'],
  ['全局工具规则已关闭，未派发生图。','Global tool rules are off. No image request was sent.'],
  ['请只选择已支持原生生图的 Gemini。','Select only Gemini with native image generation enabled.'],
  ['Gemini 的原生生图连接未就绪，未改发文字任务。','Gemini’s native image connector is unavailable. No text-only request was sent.'],
  // Hub requests
  ['参数层级过多。','The request parameters are nested too deeply.'],
  ['缺少本次请求编号。','This request needs an ID.'],
  ['请明确原失败成员及其运行编号。','Identify the failed member and its original run ID.'],
  ['列表筛选参数无效。','Invalid list filters.'],
  ['每页 1 至 100 条，偏移量须为非负整数。','Use 1 to 100 items per page and a nonnegative integer offset.'],
  ['成员、编号或归档筛选无效。','Invalid member, ID or archive filter.'],
  ['未找到专用连接，请检查原版安装。','Connector not found. Check the original installation.'],
  ['其他版本正在使用专用连接','Another version is using the connector'],
  ['正在检查连接','Checking the connection'],
  ['经典版端口无法核实，暂缓投递','Could not verify the classic hub port. Delivery is on hold.'],
  ['专用连接已就绪','Connector ready'],
  ['请求长度不符合要求。','Invalid request size.'],
  ['文件过大。','File too large.'],
  ['文件传输不完整。','The file transfer was incomplete.'],
  ['只接受本机协作中心的请求。','Only requests from the local hub are accepted.'],
  ['后台正在切换。','The hub service is switching over.'],
  ['任务不存在。','Task not found.'],
  ['没有找到此请求的回执。','No receipt found for this request.'],
  ['没有这个页面。','Page not found.'],
  ['项目已归档，请先恢复。','Restore the archived project first.'],
  ['只接受文件分块。','Only file chunks are accepted.'],
  ['项目已归档。','Project archived.'],
  ['只接受文件。','Only files are accepted.'],
  ['文件名无效。','Invalid filename.'],
  ['请求格式无效。','Invalid request format.'],
  ['需要 JSON 参数。','JSON parameters are required.'],
  ['参数无效。','Invalid parameters.'],
  ['归档项目为只读。','Archived projects are read-only.'],
  ['缺少本次评审请求编号，请刷新后再操作。','Missing review request ID. Refresh before continuing.'],
  ['请求编号已使用，请核对当前评审。','This request ID is already in use. Check the current review.'],
  ['请先将所有提案人加入项目。','Add all contributors to the project first.'],
  ['看图连接尚未就绪。','Image viewing is unavailable.'],
  ['一次最多选 6 份材料。','Select up to six attachments at a time.'],
  ['请选择两到三位不同成员、一到两轮及其中一人汇总。自动评审不接收原图、原件或生图任务。','Choose two or three distinct members, one or two rounds and a participating member to summarize. Automatic reviews cannot use original images, workspace files or image generation.'],
  ['需要明确选择发送原图，请刷新面板或设置 imageMode 为 original。','Confirm that you want to send original images. Refresh the dashboard or set imageMode to original.'],
  ['所选成员的图片连接尚未就绪，请查看使用指南或改选已支持图片的成员。未派发。','A selected member cannot receive images. Check the guide or choose members with image support. Nothing was sent.'],
  ['所选成员的工作区连接尚未就绪，未派发。','A selected member cannot receive workspace files. Nothing was sent.'],
  ['这份文件还有任务或评审在使用。','A task or review is still using this file.'],
  ['没有配置经典版。','The classic hub is not configured.'],
  ['原版端口尚未核实，未打开。','The original hub port could not be verified. The page stayed closed.'],
  ['经典版启动失败，请使用原目录中的打开协作中心.cmd。','Could not start the classic hub. Run the launcher in its original folder.'],
  ['没有这项操作。','Unknown action.'],
  ['操作未完成，请核对输入、目录及文件权限。','The operation did not finish. Check the input, folder and file permissions.'],
  ['数据目录不是普通目录','The data folder must be a regular directory.'],
  // Image staging and annotations
  ['图片附件校验失败。','The image attachment failed verification.'],
  ['无法准备图片附件，请检查共享文件及本机临时目录。','Could not prepare the images. Check Shared files and the local temporary folder.'],
  ['画布数据无效。','Invalid canvas data.'],
  ['标注暂时无法读写，请检查项目目录和权限。','Could not access annotations. Check the project folder and permissions.'],
  ['画布目录不可用。','The canvas folder is unavailable.'],
  ['标注文件异常，已停止读写。','The annotation file is invalid. Access stopped.'],
  ['材料列表无效。','Invalid attachment list.'],
  ['图片列表无效。','Invalid image list.'],
  ['仅标记位置，具体意见见成员原文。','Location only. See the member’s original reply for details.'],
  ['图片编号无效。','Invalid image ID.'],
  ['请在共享文件中选择可用的图片。','Choose an available image from Shared files.'],
  ['标注与原图不匹配或数据已损坏。','The annotations do not match the original image or the data is damaged.'],
  ['这张图片的标注已满。','This image has reached its annotation limit.'],
  ['未知的画布操作。','Unknown canvas action.'],
  ['标注参数有误。','Invalid annotation parameters.'],
  ['请在图片范围内点选或框选。','Select a point or draw a box within the image.'],
  ['请输入 1 至 300 字的评论。','Enter a comment of 1 to 300 characters.'],
  ['标注编号无效。','Invalid annotation ID.'],
  ['标注已被删除。','This annotation has been deleted.'],
  ['只能删除自己的标注。','You can only delete your own annotations.'],
  ['任务或成员无效。','Invalid task or member.'],
  // Native image generation
  ['未能核对本轮生图原件，请检查固定会话的文件名和生成时间。','Could not verify the generated original. Check its filename and creation time in the linked chat.'],
  ['请在回复中单独一行写【原图】和本次生成的图片文件名。','On a separate line, enter the original image marker followed by the generated filename.'],
  ['本轮输出目录应仅包含回复中列明的那张原图。','The output folder must contain only the original image named in the reply.'],
  ['原图不能为空或超过 20 MiB。','The original must be nonempty and no larger than 20 MiB.'],
  ['生图原件格式或尺寸校验失败，未收取图片。','The original image failed format or dimension checks. The image was rejected.'],
  ['不能将参考图原样作为新图交付。','An unchanged reference image cannot be submitted as a new image.'],
  ['工作区原图回执校验失败，请核对已接收的文件。','The workspace image receipt failed verification. Check the files received.'],
  // Task queue
  ['等待分配','Waiting for assignment'],
  ['投递可能已经生效，请先核对回执。','The request may have been sent. Check the receipt first.'],
  ['后台已中断，未自动重发。','The hub service was interrupted. No automatic retry was sent.'],
  ['后台已重启或停止，等待手动继续。','The hub restarted or stopped. Waiting for you to resume.'],
  ['任务目录无效，请检查是否使用了链接。','Invalid task folder. Check for linked directories.'],
  ['任务文件异常。','Invalid task file.'],
  ['任务目录必须使用绝对路径。','The task folder must use an absolute path.'],
  ['任务编号冲突。','Task ID conflict.'],
  ['任务记录过长。','The task record is too long.'],
  ['无法安全保存任务，已停止投递。请检查目录和磁盘空间后重启。','Could not safely save the task. Sending stopped. Check the folder and disk space, then restart the hub.'],
  ['任务存储异常，已停止投递。','Task storage failed. Sending stopped.'],
  ['后台正在关闭。','The hub is shutting down.'],
  ['有任务记录无法读取，无法排除重复投递，请核对任务目录。','An unreadable task record prevents duplicate checks. Check the task folder.'],
  ['此请求编号已用于不同的操作或参数，请核对原任务。','This request ID was used for a different action or parameters. Check the original task.'],
  ['请求编号或摘要无效。','Invalid request ID or digest.'],
  ['请填写任务。','Enter a task.'],
  ['请填写任务内容。','Enter a task brief.'],
  ['请至少选择一位不同的成员。','Select at least one member without duplicates.'],
  ['分工格式有误。','Invalid assignment format.'],
  ['请选择最多六个不同的共享文件。','Choose up to six distinct shared files.'],
  ['选中的文件不可用。','A selected file is unavailable.'],
  ['任务的评审或材料信息无效。','Invalid review or attachment details.'],
  ['任务操作无效。','Invalid task action.'],
  ['请先恢复归档任务。','Restore the archived task first.'],
  ['任务当前无法暂停。','This task cannot be paused right now.'],
  ['任务没有暂停。','The task is not paused.'],
  ['任务已经结束。','The task has already ended.'],
  ['已停止接收，已提交的请求可能仍在生成。','Stopped accepting replies. Requests already sent may still be running.'],
  ['未投递。','Not sent.'],
  ['请明确选择失败、已停止或中断的成员，并确认需要重新投递。','Select a failed, stopped or interrupted member and confirm that you want to resend.'],
  ['任务结束后才能归档。','Wait for the task to end before archiving it.'],
  ['任务未归档。','The task is not archived.'],
  ['等待成员上线','Waiting for the member to come online'],
  ['等待上一项任务结束','Waiting for the previous task to finish'],
  ['准备投递','Preparing to send'],
  ['共享文件已不可用，未投递。','A shared file is no longer available. Nothing was sent.'],
  ['回复为空或过长，请核对原会话。','The reply is empty or too long. Check the original chat.'],
  ['没有可核验的生图原件，未记为完成。','No original image could be verified. The task remains incomplete.'],
  ['已完成','Completed'],
  ['文件中心回执异常。','Invalid shared file receipt.'],
  ['正文已保存，未生成共享文件。','The reply was saved, but no shared file was created.'],
  ['已补存共享副本，未重发。','Shared copy saved. Nothing was resent.'],
  ['仅限已结束的普通文字任务。','Only finished standard text tasks are eligible.'],
  ['请核对原任务及成员。','Check the original task and member.'],
  ['请核对已完成的原单和运行编号。','Check the completed task and original run ID.'],
  ['该回复不满足补存条件。','This reply is not eligible for a shared copy.'],
  ['仍无法写入共享副本，原回复保留，未重发。','The shared copy could not be saved. The original reply was kept. Nothing was resent.'],
  ['请检查文件中心。','Check Shared files.'],
  ['未完成','Incomplete'],
  ['未验证原图，未改用其他方式。','The original image was not verified. No alternative method was used.'],
  ['任务执行失败，请检查连接和回执后决定是否重试。','The task failed. Check the connection and receipt before deciding whether to retry.'],
  // Workspace transfer
  ['文件工作区回执或副本异常，已停止本轮传输。','The workspace receipt or file copy is invalid. Transfer stopped for this round.'],
  ['工作区文件大小已变化，请重新选择。','The workspace file size changed. Select it again.'],
  ['工作区文件内容已变化，未派发。','The workspace file content changed. Nothing was sent.'],
  ['工作区参数无效，请重建任务。','Invalid workspace parameters. Create a new task.'],
  ['此连接仅支持 Gemini 原生生图。','This connector only supports Gemini for native image generation.'],
  ['工作区附件无效。','Invalid workspace attachment.'],
  ['工作区附件扩展名无效。','Invalid workspace attachment extension.'],
  ['专用连接未确认本轮工作区清单，已拒收。','The connector did not confirm this round’s workspace manifest. Transfer rejected.'],
  ['工作区副本被改动，已拒收。','The workspace copy was modified and rejected.'],
  ['成员一次最多交付 6 个不同名的文件。','Each member may submit up to six files with distinct names.'],
  ['工作区成果包含不支持的文件名或格式，已拒收。','Rejected a workspace result with an unsupported filename or format.'],
  ['待接收的成果已改变，已中止。','The output changed before collection. Transfer stopped.'],
  ['接收时成果已改变，请检查任务文件。','The output changed during collection. Check the task files.'],
  // Codex workspace outputs
  ['工作区原件已变更或无法核验，请重新选择。','The original workspace file changed or could not be verified. Select it again.'],
  ['Codex 未返回有效的工作区成果格式，未将原始响应写入聊天。','Codex returned an invalid workspace result. The raw response was kept out of the chat.'],
  ['工作区参数无效。','Invalid workspace parameters.'],
  ['工作区图片格式无效。','Invalid workspace image format.'],
  ['Codex 无法准备工作区原件，请检查文件格式、图片尺寸及文件完整性。','Codex could not prepare the workspace files. Check file formats, image dimensions and file integrity.'],
  ['原样转交需要在本轮要求中指明工作区原件编号，例如「原样回传 #1」。','To return a file unchanged, specify its workspace file number in the request.'],
  ['Codex 新增文本原件合计不得超过 1 MiB。','New text files from Codex must total 1 MiB or less.'],
  ['工作区成果回执校验失败，请核对已收到的文件。','The workspace output receipt failed verification. Check the files received.'],
  ['Codex 未能交付全部工作区原件，请检查工作区容量和已收到的文件。','Codex could not deliver every file. Check workspace capacity and the files received.'],
  // Storage and file integrity
  ['工作区文件路径异常，请使用普通本机目录和文件。','Invalid workspace path. Use regular local folders and files.'],
  ['工作区文件已变更，校验失败，请重新选择原件。','The workspace file changed and failed verification. Select the original again.'],
  ['工作区文件不存在或已移除。','Workspace file not found or removed.'],
  ['正在处理这个文件，请稍后再试。','This file is being processed. Try again later.'],
  ['工作区磁盘空间不足。','Insufficient disk space for the workspace.'],
  ['工作区读写失败，请检查本机目录、磁盘空间与文件权限。','Could not access the workspace. Check the local folder, disk space and file permissions.'],
  ['工作区文件信息无效。','Invalid workspace file information.'],
  ['文件名或扩展名无效。请使用受支持的普通文件名。','Invalid filename or extension. Use a supported plain filename.'],
  ['单个文件必须大于 0 字节且不超过 8 GiB。','Each file must be nonempty and no larger than 8 GiB.'],
  ['SHA-256 校验值无效。','Invalid SHA-256 checksum.'],
  ['文件超过允许大小。','The file exceeds the allowed size.'],
  ['工作区文件编号无效。','Invalid workspace file ID.'],
  ['找不到此上传，请重新选择文件。','Upload not found. Select the file again.'],
  ['上传位置不一致，请核对断点。','Upload offset mismatch. Check the resume point.'],
  ['上传分块无效，单块最多 4 MiB。','Invalid upload chunk. Each chunk must be 4 MiB or smaller.'],
  ['写入分块失败。','Failed to write the upload chunk.'],
  ['文件上传尚未完成。','This upload is still incomplete.'],
  ['文件 SHA-256 校验失败，请重新上传。','The file failed SHA-256 verification. Upload it again.'],
  ['工作区 PNG 不完整，未发送。','The workspace PNG is incomplete. Nothing was sent.'],
  ['工作区 PNG 结构或 CRC 校验失败，未发送。','Workspace PNG structure or CRC check failed. Nothing was sent.'],
  // File exchange
  ['主 Agent 工作区不可用。','The lead agent’s workspace is unavailable.'],
  ['人设预设记录异常。','Invalid persona preset record.'],
  ['请核实本机工作区目录。','Check the local workspace folder.'],
  ['主 Agent 无效。','Invalid lead agent.'],
  ['最多选 6 份不同的工作区原件。','Select up to six distinct workspace files.'],
  ['工作区原件已移除或被修改，未发送。','A workspace file was removed or changed. Nothing was sent.'],
  ['每位成员最多回传 6 份原件。','Each member can return up to six original files.'],
  ['请选择是否按人设说话。','Choose whether to use persona voices.'],
  ['无效的原件编号。','Invalid original file ID.'],
  ['文件校验值无效。','Invalid file checksum.'],
  ['仍有任务使用该原件，暂时不能移除。','A task is using this file. It cannot be removed yet.'],
  ['工作区操作无效。','Invalid workspace action.'],
  ['分块校验未通过。','Chunk verification failed.'],
  ['无效的下载范围。','Invalid download range.'],
  ['下载范围超出文件大小。','The download range exceeds the file size.'],
  ['文件已变化，已取消下载。','The file changed. Download canceled.'],
  // Reviews
  ['交叉评审','Cross-review'],
  ['各自修订','Individual revisions'],
  ['汇总','Summary'],
  ['继续修改','Further revision'],
  ['评审记录不完整，请先核对原任务。','The review record is incomplete. Check the original task first.'],
  ['给下一阶段的说明合计最多 600 字。','Notes for the next stage may total up to 600 characters.'],
  ['评审目录无效。','Invalid review folder.'],
  ['评审文件异常。','Invalid review file.'],
  ['评审启动失败，请核对原任务。','Could not start the review. Check the original task.'],
  ['评审需要项目的绝对目录。','The review requires an absolute project path.'],
  ['上次投递未全部完成，请核对各成员回执后单独重试。','The previous delivery was incomplete. Check each member’s receipt and retry individually.'],
  ['后台已重启，未自动继续。','The hub restarted. The review awaits manual resumption.'],
  ['无法确认上次投递，请先核对任务记录。','Could not confirm the previous delivery. Check the task record first.'],
  ['评审进度无法安全保存，已停止推进。请检查磁盘和目录后重启。','Could not safely save review progress. The review stopped. Check the disk and folder, then restart the hub.'],
  ['评审正在处理或存储不可用，请核对当前进度。','The review is busy or storage is unavailable. Check its current progress.'],
  ['请选择一项已完成的独立任务。','Select a completed independent task.'],
  ['请从两到三位成员均已完成的独立任务开始评审。','Start with an independent task completed by two or three members.'],
  ['原任务材料已不可用，未派发新阶段。','The original attachments are unavailable. No new stage was sent.'],
  ['评审会在后续阶段再次发送原图，请先明确确认。','Later review stages will resend the original images. Confirm first.'],
  ['阶段任务与评审记录不符。','The stage task does not match the review record.'],
  ['前一阶段尚未全部完成。','The previous stage is incomplete.'],
  ['存在多条未核实的阶段记录，请先核对。','Multiple unverified stage records were found. Check them before continuing.'],
  ['已找到上次投递，未自动继续。','Found the previous delivery. The review awaits manual resumption.'],
  ['阶段派发未确认，未自动重发。请核对后手动继续。','Stage delivery was not confirmed. No automatic retry was sent. Check the receipt before resuming manually.'],
  ['无法确认阶段投递，请核对已有任务。','Cannot confirm stage delivery. Check existing tasks.'],
  ['这项任务已有评审记录，请先核对原评审。','This task already has a review. Check the existing review first.'],
  ['请选择一到两轮及原成员中的汇总人。','Choose one or two rounds and an original member to summarize.'],
  ['原图选项无效。','Invalid original image option.'],
  ['本阶段未全部完成，已暂停推进。请核对回执并单独重试未完成的成员。','This stage is incomplete. The review paused. Check receipts and retry only members who did not finish.'],
  ['评审无法推进，请检查任务与原材料。','The review cannot proceed. Check the task and original materials.'],
  ['评审不存在或已经停止。','The review does not exist or has stopped.'],
  ['评审阶段已变化或缺少阶段编号，请刷新后再确认。','The stage changed or its ID is missing. Refresh before confirming.'],
  ['评审已完成。','Review complete.'],
  ['评审当前无法暂停。','The review cannot be paused right now.'],
  ['末阶段请等待完成后指定一位成员继续修改。','Wait for the final stage to finish, then select one member to revise the result.'],
  ['当前没有暂停的阶段。','No stage is paused.'],
  ['有任务记录无法读取，未重新派发。','A task record was unreadable. Nothing was resent.'],
  ['请单独重试未完成的成员。','Retry each unfinished member separately.'],
  ['末阶段请在完成后继续修改。','Wait for the final stage to finish before requesting more changes.'],
  ['请指定当前阶段需要重试的成员。','Choose the member to retry in this stage.'],
  ['请在汇总后指定原成员并说明要修改的内容。','After the summary, select an original member and describe the changes.'],
  ['评审操作无效。','Invalid review action.'],
  // Project data and versions
  ['项目记录损坏或格式不兼容，已保留原文件。','The project record is damaged or incompatible. The original file was kept.'],
  ['项目目录或文件异常，请检查是否使用了链接。','Invalid project folder or file. Check for links.'],
  ['项目读写失败，请检查本机数据目录、权限和磁盘空间。','Could not access the project. Check the local data folder, permissions and disk space.'],
  ['需要填写单行文字。','Enter a single line of text.'],
  ['项目目录必须是绝对路径。','The project folder must use an absolute path.'],
  ['项目编号无效。','Invalid project ID.'],
  ['没有找到此项目。','Project not found.'],
  ['成果内容校验失败，已停止读取。','The output failed verification. Reading stopped.'],
  ['没有找到本项目的成果版本。','Output version not found in this project.'],
  ['请选择 1 至 3 位不同成员。','Choose one to three distinct members.'],
  ['项目编号冲突。','Project ID conflict.'],
  ['项目已被其他进程修改，请重新加载后再试。','Another process changed the project. Reload and try again.'],
  ['项目记录过大，请新建项目。','The project record is too large. Create a new project.'],
  ['请指定项目操作。','Specify a project action.'],
  ['请先恢复已归档的项目。','Restore the archived project first.'],
  ['没有找到本项目的记忆版本。','Memory version not found in this project.'],
  ['评审问题无效。','Invalid review question.'],
  ['这项问题已有决策，请从项目记忆核对。','This question already has a decision. Check Project memory.'],
  ['没有找到本项目的决策。','Decision not found in this project.'],
  ['默认项目不能归档。','The default project cannot be archived.'],
  ['该项目尚未归档。','The project is not archived.'],
  ['成果来源或成员无效。','Invalid output source or member.'],
  ['不支持该项目操作。','Unsupported project action.'],
  // Workspace actions
  ['请填写有效的模型 ID 与推理强度。','Enter a valid model ID and reasoning effort.'],
  ['模型配置异常。','Invalid model configuration.'],
  ['请明确授权发送原图。','Explicitly authorize sending original images.'],
  ['本轮上下文过长，请减少附件或缩短分工。','This round has too much context. Remove attachments or shorten assignments.'],
  ['请选择本项目的成员。','Select members of this project.'],
  ['请选择有效的主 Agent 和人设模式。','Choose a valid lead agent and persona setting.'],
  ['原件和普通材料合计最多 6 份。','Choose up to six files in total, including workspace originals and regular attachments.'],
  ['最多 6 份材料。','Up to six attachments.'],
  ['请先完成或停止当前项目的活动任务与评审。','Finish or stop active tasks and reviews in this project first.'],
  ['评审已改变，请重新选择待决问题。','The review changed. Select the pending question again.'],
  ['只能保存已完成的成员成果。','You can only save a member’s completed output.'],
  ['请从评审主任务控制所有阶段。','Control all stages from the main review task.'],
  ['请先完成或停止交叉评审。','Finish or stop the cross-review first.'],
 ]);
 const fields=new Map([
  ['标题','Title'],
  ['任务内容','Task brief'],
  ['成员分工','Member assignment'],
  ['项目名称','Project name'],
  ['成果标题','Output title'],
  ['成果正文','Output text'],
  ['用户决策','Decision'],
  ['项目记忆','Project memory'],
 ]);

 // Only allow the exact combinations emitted by ag.cjs. Never replace an
 // arbitrary substring just because it resembles a progress message.
 const delivery=new Set(['准备独立投递','等待专用连接投递','已投递，等待独立回复']);
 const count=(n,unit)=>n+' '+unit+(n==='1'?'':'s');
 function dispatch(s){
  const match=/^(准备独立投递|等待专用连接投递|已投递，等待独立回复|已投递工作区(?:原件|全文) \d+ 份，等待回传|已请求查看 \d+ 张图片)( · 附完整原文| · 材料含节选)?( · 长文件名已缩写)?$/.exec(s);
  if(!match)return;
  const [,status,excerpt,shortened]=match;
  let text;
  if(delivery.has(status))text=messages.get(status);
  else{
   const n=status.match(/\d+/)[0];
   text=status.startsWith('已请求查看')?'Requested viewing of '+count(n,'image'):
    (status.startsWith('已投递工作区全文')?'Sent the full text of ':'Sent ')+count(n,'workspace file')+'. Waiting for results';
  }
  return text+(excerpt===' · 附完整原文'?' · Full input attached':excerpt?' · Includes excerpts':'')+(shortened?' · Long filenames shortened':'');
 }


 function checkedText(value){
  const marker='【材料不全】',s=value.startsWith(marker)?value.slice(marker.length):value;
  if(s!==value&&messages.has(s))return messages.get(s);
  let m;
  if((m=/^工作区 #(\d+) 原件已变更或无法核验，未派发。请重新选择原件。$/.exec(s)))
   return 'Workspace file #'+m[1]+' changed or cannot be verified. Select the original again. Nothing was sent.';
  if((m=/^工作区 #(\d+) 并非完整有效的 UTF-8 文本或正文为空。请提供文字版。$/.exec(s)))
   return 'Workspace file #'+m[1]+' is empty or contains invalid UTF-8. Provide a text version.';
  if((m=/^工作区 #(\d+) 不是可校验的非空文本原件。请重新选择。$/.exec(s)))
   return 'Workspace file #'+m[1]+' cannot be verified. Select a nonempty text original.';
  if((m=/^工作区需至少 (\d+) 页，超过单轮 (\d+) 次工具调用上限。请拆分材料，未派发。$/.exec(s)))
   return 'Workspace files need at least '+m[1]+' pages, exceeding the '+m[2]+' tool calls per turn. Split the files. Nothing was sent.';
  if((m=/^附件 #(\d+) 为空、为节选或无法确认全文。请提供完整 UTF-8 文本。$/.exec(s)))
   return 'File #'+m[1]+' is empty, excerpted or unverifiable. Provide the complete UTF-8 text.';
  if(/^工作区尚未完整交付：#\d+ 缺字节 \[\d+, \d+\)(，#\d+ 缺字节 \[\d+, \d+\))*。未接收成果。$/.test(s))
   return 'Missing workspace bytes: '+Array.from(s.matchAll(/#(\d+) 缺字节 \[(\d+), (\d+)\)/g),r=>'#'+r[1]+' ['+r[2]+', '+r[3]+')').join(', ')+'. Results were rejected.'
 }

 function translate(s){
  if(typeof s!=='string'||!s||s.length>1024||/[\r\n]/.test(s))return s;
  if(messages.has(s))return messages.get(s);
  const cause=/^((?:(?:codex|claude|gemini) · )?(?:(?:MDN|Purili|Tavily) · )?)(?:收到 (\d{1,7}) 个字符。)?(.+)$/.exec(s);
  if(cause&&(cause[1]||cause[2])&&messages.has(cause[3]))
   return cause[1]+(cause[2]?'Received '+cause[2]+' characters. ':'')+messages.get(cause[3]);
  const preflight=/^((?:(?:codex|claude|gemini) · )?)派发前检查未通过，按成员报告【材料不全】处理。(.*)$/.exec(s);
  if(preflight){
   const reason=messages.get(preflight[2])||checkedText(preflight[2]);
   if(reason||!preflight[2])return preflight[1]+'Material check failed before dispatch.'+(reason?' '+reason:'')
  }
  const status=dispatch(s)||checkedText(s);
  if(status)return status;
  let m;
  if((m=/^回复有 (\d+) 个字符，超过 12000 个字符上限。原件已保留，未自动重发。$/.exec(s)))
   return 'The reply has '+m[1]+' characters, exceeding the limit of 12000. The original was kept. No automatic retry was sent.';
  if((m=/^回复文件有 (\d+) 字节，超过 160000 字节上限。原件已保留，未自动重发。$/.exec(s)))
   return 'The reply file contains '+m[1]+' bytes, exceeding the limit of 160000 bytes. The original was kept. No automatic retry was sent.';
  if((m=/^(.{1,4})格式不正确或超过 (\d+) 字。$/u.exec(s))&&fields.has(m[1]))
   return fields.get(m[1])+' has an invalid format or exceeds '+m[2]+' characters.';
  if((m=/^(项目名称|成果标题)需要填写单行文字。$/.exec(s)))
   return fields.get(m[1])+' must fit on one line.';
  if((m=/^已准备 (\d+) 张本轮图片$/.exec(s)))return 'Prepared '+count(m[1],'image')+' for this round';
  if((m=/^已接收 (\d+) 份工作区成果$/.exec(s)))return 'Received '+count(m[1],'workspace output');
  if((m=/^正在结合 (\d+) 张图片作答$/.exec(s)))return 'Preparing a reply using '+count(m[1],'image');
  if((m=/^工具名称由成员报告，已核验本轮新图和工作区副本 · (\d+) KiB$/.exec(s)))
   return 'Tool name reported by the member. New image and workspace copy verified · '+m[1]+' KiB';
  if((m=/^图片附件 (\d+) · (\d+)×(\d+)$/.exec(s)))return 'Image '+m[1]+' · '+m[2]+'×'+m[3];
  if((m=/^仅文件信息，(PNG|JPG|JPEG|WEBP|PDF|GLB|ZIP)，(\d+) 字节(，\d+ × \d+)?。$/.exec(s)))
   return 'Metadata only · '+m[1]+' · '+count(m[2],'byte')+(m[3]?' · '+m[3].slice(1):'');
  if((m=/^PNG 结束块 IEND 后还有 (\d+) 字节。请在普通材料上传时确认仅上传去尾副本。$/.exec(s)))
   return 'Found '+count(m[1],'byte')+' after PNG IEND. Use the regular upload and confirm sending only a copy with the trailing bytes removed.';
  if((m=/^工作区 PNG 结束块后还有 (\d+) 字节，未发送。请先通过普通材料确认上传去尾副本。$/.exec(s)))
   return 'Workspace PNG has '+count(m[1],'byte')+' after IEND. Nothing was sent. Use the regular upload and confirm sending a trimmed copy first.';
  if((m=/^正在核验工作区原件 (\d+) \/ (\d+)$/.exec(s)))return 'Verifying workspace file '+m[1]+' of '+m[2];
  if((m=/^正在收取成果 (\d+) \/ (\d+)$/.exec(s)))return 'Collecting output '+m[1]+' of '+m[2];
  // The filename belongs to the user. Preserve it byte for byte, even if
  // part of its name happens to match a system label.
  if((m=/^核对工作区原件 · ([^\\/\r\n]{1,320})$/u.exec(s)))return 'Checking workspace file · '+m[1];
  const saved='正文已保存，未生成共享文件。';
  if(s.startsWith(saved)&&messages.has(s.slice(saved.length)))
   return messages.get(saved)+' '+messages.get(s.slice(saved.length));
  return s;
 }
 window.HubEnglishMessage=translate;
})();
