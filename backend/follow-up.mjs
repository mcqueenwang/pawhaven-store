export function followUp(record) {
  const { customizationId, quantity, proofStatus, petName, selectedOptions } = record;
  const pet = petName ? ' for ' + petName.replace(/[\r\n]+/g, ' ') : '';
  const buyerDrafts = {
    draft: 'Thanks for uploading your pet photo! We received your acrylic charm request' + pet + '. We will send a design preview for you to review before production.',
    proof_sent: 'Your acrylic charm preview is ready. Please review it using the private design link and either approve the design or tell us what you would like changed.',
    revision_requested: 'Thanks for your feedback. We will review the changes you requested and send a new design preview for your approval.',
    approved: 'Thanks for approving your design! We have recorded your approval and will update you once the production schedule is confirmed.'
  };
  const settings = ['Size', 'Finish', 'Hardware'].map(key =>
    selectedOptions?.[key] ? key + '：' + selectedOptions[key].replace(/[\r\n]+/g, ' ') : ''
  ).filter(Boolean).join('；');
  return {
    customizationId, quantity, proofStatus, petName, selectedOptions,
    customerEmail: record.customerEmail,
    notes: record.notes,
    photoPreference: record.photoPreference,
    revisionNotes: proofStatus === 'revision_requested' ? record.revisionNotes : undefined,
    proofAvailable: proofStatus === 'approved' && Boolean(record.proofObjectKey),
    buyerDraft: buyerDrafts[proofStatus] || '',
    productionDraft: proofStatus === 'approved' && record.proofObjectKey ?
      '你好，这单是宠物照片定制亚克力挂件，共 ' + quantity + ' 件。' +
      (settings ? '规格：' + settings + '。' : '') + '请以随这条消息附上的买家已确认设计稿为准。' : '',
    supplierDraft: [
      '你好，想确认宠物照片定制亚克力挂件的单件合作。每单会换一张宠物照片，能长期按单件接单吗？',
      '这单需要 ' + quantity + ' 件。' + (settings ? '规格：' + settings + '。' : ''),
      '请分别报单件价、每次换图是否需要重收打样或制版费、确认稿后的生产时间。',
      '可以直发美国吗？请分别告知国内寄出和直发美国的运费、时效，以及是否提供追踪单号。谢谢！'
    ].join('\n')
  };
}

export const followUpPage = `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PAWMOIRE 跟单台</title>
<style>
body{font:16px system-ui;color:#26352e;background:#f3f0e8;margin:0}main{max-width:820px;margin:auto;padding:2rem 1rem}
section{background:white;border:1px solid #ddd9cf;border-radius:12px;padding:1.25rem;margin:1rem 0}
label{display:block;margin:.7rem 0}input,textarea,select,button{font:inherit;padding:.55rem;box-sizing:border-box}input:not([type=checkbox]),textarea,select{width:100%}
textarea{min-height:8rem}button{background:#234f40;color:white;border:0;border-radius:.4rem;cursor:pointer;margin:.3rem .25rem .3rem 0}
img{max-width:100%;max-height:320px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}
</style>
<main><h1>PAWMOIRE 跟单台</h1>
<form id="login"><label>店主访问令牌<input id="token" type="password" required autocomplete="off"></label><button>读取订单</button></form>
<p id="status" role="status"></p>
<section id="queue" hidden><label>亚克力挂件订单<select id="orders"></select></label><button id="next" hidden>下一页</button></section>
<section id="detail" hidden>
<h2 id="state"></h2><pre id="summary"></pre>
<button id="photo">查看买家照片</button><button id="approvedImage" hidden>查看已确认设计稿</button>
<img id="image" alt="订单图片" hidden>
<form id="proof" hidden><label>上传设计稿<input name="proof" type="file" accept="image/jpeg,image/png,image/webp" required></label><button>生成买家审稿链接</button></form>
<label>英文买家回复<textarea id="buyer" readonly></textarea></label>
<button data-copy="buyer">复制买家回复</button><button id="retake">生成英文补图请求</button>
<label>中文供应商询价<textarea id="supplier" readonly></textarea></label><button data-copy="supplier">复制 1688 询价</button>
<form id="handoff" hidden>
<label>已核对的含运费报价与交期<input id="terms" maxlength="300" required placeholder="含打样费、运费的总价及交货日期"></label>
<label><input id="approval" type="checkbox" required> 我已同意以上报价和交期</label>
<button>生成生产交接草稿</button><a id="download" hidden>下载已确认稿</a>
<label>生产交接草稿<textarea id="production" readonly></textarea></label><button type="button" data-copy="production">复制交接草稿</button>
</form>
</section></main>
<script>
const el = id => document.getElementById(id);
let token, order, cursor, imageUrl, requestNumber = 0;
const proofLinks = new Map();
function report(message) { el('status').textContent = message; }
function resetImage() {
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = null;
  el('image').removeAttribute('src');
  el('image').hidden = true;
  el('download').hidden = true;
}
async function api(path, body) {
  const response = await fetch('/api/admin/customizations' + path, {
    method: body ? 'POST' : 'GET', body, headers: { Authorization: 'Bearer ' + token }
  });
  if (!response.ok) throw Error((await response.json()).error || '请求失败');
  return response;
}
function resilient(action) {
  return async event => {
    event.preventDefault();
    const button = event.submitter || (event.currentTarget.tagName === 'BUTTON' && event.currentTarget);
    if (button) button.disabled = true;
    try { await action(event); } catch (error) { report(error.message); }
    finally { if (button) button.disabled = false; }
  };
}
async function loadQueue(after) {
  requestNumber++;
  order = null;
  el('queue').hidden = true;
  el('detail').hidden = true;
  resetImage();
  const page = await (await api('/follow-ups' + (after ? '?cursor=' + encodeURIComponent(after) : ''))).json();
  cursor = page.cursor;
  el('orders').replaceChildren(new Option('请选择订单', ''));
  for (const item of page.items) el('orders').add(new Option((item.petName || '未填写宠物名') + ' · ' + item.customizationId, item.customizationId));
  el('next').hidden = !cursor;
  el('queue').hidden = false;
  report(page.items.length ? '已读取订单' : cursor ? '本页无亚克力挂件订单，可继续翻页' : '本页没有亚克力挂件订单');
}
function orderPath(suffix) { return '/' + encodeURIComponent(order.customizationId) + '/' + suffix; }
async function loadOrder(id) {
  resetImage();
  el('detail').hidden = true;
  order = null;
  const request = ++requestNumber;
  if (!id) return;
  const next = await (await api('/' + encodeURIComponent(id) + '/follow-up')).json();
  if (request !== requestNumber) return;
  order = next;
  el('state').textContent = ({
    draft: '待制作设计稿', proof_sent: '等待买家审稿',
    revision_requested: '买家要求修改', approved: '买家已确认设计稿'
  })[order.proofStatus] || '待核对订单状态';
  el('summary').textContent = [
    '收件邮箱：' + order.customerEmail, '数量：' + order.quantity,
    ...Object.entries(order.selectedOptions || {}).map(([name, value]) => name + '：' + value),
    order.photoPreference && '照片要求：' + order.photoPreference,
    order.notes && '买家备注：' + order.notes,
    order.revisionNotes && '修改意见：' + order.revisionNotes
  ].filter(Boolean).join('\\n');
  el('proof').hidden = !['draft', 'revision_requested'].includes(order.proofStatus);
  el('approvedImage').hidden = !order.proofAvailable;
  el('handoff').reset();
  el('handoff').hidden = !order.productionDraft;
  el('production').value = '';
  el('download').hidden = true;
  const link = proofLinks.get(id);
  el('buyer').value = order.proofStatus === 'proof_sent' && link ? order.buyerDraft + '\\n' + link : order.buyerDraft;
  el('supplier').value = order.supplierDraft;
  el('detail').hidden = false;
  report('');
}
el('login').onsubmit = resilient(async () => {
  if (el('token').value) token = el('token').value;
  el('token').value = '';
  await loadQueue('');
});
el('next').onclick = resilient(() => loadQueue(cursor));
el('orders').onchange = resilient(event => loadOrder(event.target.value));
el('proof').onsubmit = resilient(async event => {
  const id = order.customizationId;
  const uploaded = await (await api(orderPath('proof'), new FormData(event.target))).json();
  if (order?.customizationId !== id) return;
  proofLinks.set(id, uploaded.proofUrl);
  event.target.reset();
  event.target.hidden = true;
  el('state').textContent = '等待买家审稿';
  el('buyer').value = 'Your PAWMOIRE design preview is ready! Please review it here and approve the design or request changes:\\n' + uploaded.proofUrl;
  report('审稿链接已生成，可以复制英文回复发给买家');
});
async function showImage(suffix) {
  const id = order.customizationId;
  const blob = await (await api(orderPath(suffix))).blob();
  if (order?.customizationId !== id) return;
  resetImage();
  imageUrl = URL.createObjectURL(blob);
  el('image').src = imageUrl;
  el('image').hidden = false;
  el('download').hidden = suffix !== 'approved-proof';
  if (suffix === 'approved-proof') {
    const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[blob.type];
    el('download').href = imageUrl;
    el('download').download = 'PAWMOIRE-' + id + '.' + extension;
  }
}
el('photo').onclick = resilient(() => showImage('photo'));
el('approvedImage').onclick = resilient(() => showImage('approved-proof'));
el('retake').onclick = () => {
  el('buyer').value = 'Could you send a sharp, well-lit photo of your pet with their face and distinctive markings clearly visible? An original photo without filters works best.';
};
el('handoff').onsubmit = resilient(() => {
  const terms = el('terms').value.trim();
  if (!terms || !order.productionDraft) throw Error('请先核对报价和交期');
  el('production').value = order.productionDraft + '\\n已核对的报价和交期：' + terms;
  report('交接草稿已生成。发给供应商时，请附上已确认稿。');
});
el('handoff').oninput = () => { el('production').value = ''; };
for (const button of document.querySelectorAll('[data-copy]')) button.onclick = resilient(async () => {
  const field = el(button.dataset.copy);
  try { await navigator.clipboard.writeText(field.value); report('已复制'); }
  catch { field.focus(); field.select(); report('已经选中文字，请按系统的复制快捷键'); }
});
</script></html>`;
