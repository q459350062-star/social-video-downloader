const $=id=>document.getElementById(id);
let currentUrl="", data=null;
function status(msg,error=false){$("status").textContent=msg;$("status").style.color=error?"#ff9b9b":"#aab4c5";}
function updateDownloadHref(){
 if(!data || !currentUrl) return;
 const params=new URLSearchParams({
  url:currentUrl,
  quality:$("formats").value||"best",
  output_mode:$("outputMode").value||"ios",
  media_type:$("mediaType").value||"video"
 });
 $("download").href="/api/download-file?"+params.toString();
}
function renderSource(s){
 const items=[
  `源站最高规格：${s.max_resolution||"未知"}`,
  `最高帧率：${s.max_fps?`${s.max_fps} FPS`:"未提供"}`,
  `视频编码：${(s.video_codecs||[]).join(" / ")||"未知"}`,
  `HDR状态：${s.hdr_status||"源站未提供明确标记"}`,
  `优先规格编码：${s.best_video_codec||"未知"}`,
  `优先规格动态范围：${s.best_dynamic_range||"未提供"}`
 ];
 $("sourceInfo").innerHTML="";
 items.forEach(t=>{const li=document.createElement("li");li.textContent=t;$("sourceInfo").appendChild(li)});
}
$("paste").onclick=async()=>{try{$("url").value=await navigator.clipboard.readText();}catch{status("浏览器未允许读取剪贴板，请长按输入框粘贴。",true)}};
$("resolve").onclick=async()=>{
 const url=$("url").value.trim(); if(!url){status("请先粘贴视频链接。",true);return}
 currentUrl=url; data=null; $("download").removeAttribute("href"); $("result").classList.add("hidden"); $("resolve").disabled=true; status("正在识别平台并读取源站可用规格…");
 const controller=new AbortController();
 const timeoutId=setTimeout(()=>controller.abort(),90000);
 try{
  const r=await fetch("/api/resolve",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url}),signal:controller.signal});
  let j;
  try{j=await r.json()}catch{throw new Error(`服务器返回了非 JSON 响应（HTTP ${r.status}），可能正在重启或暂时过载，请稍后重试。`)}
  if(!r.ok)throw new Error(j.detail||"解析失败");
  data=j; $("platform").textContent=j.platform; $("title").textContent=j.title;
  $("duration").textContent=j.duration?`时长：${Math.floor(j.duration/60)}分${j.duration%60}秒`:"";
  $("thumb").src=j.thumbnail||""; $("thumb").style.visibility=j.thumbnail?"visible":"hidden";
  $("formats").innerHTML="";
  j.choices.forEach(f=>{const o=document.createElement("option");o.value=f.quality;o.textContent=f.label;$("formats").appendChild(o)});
  renderSource(j.source||{});
  const provenance=[
   `创作者：${j.creator||"源站未提供"}`,
   `原始发布日期：${j.source_date||"源站未提供"}`,
   `内容编号：${j.source_post_id||"源站未提供"}`
  ];
  $("provenance").innerHTML="";
  provenance.forEach(t=>{const li=document.createElement("li");li.textContent=t;$("provenance").appendChild(li)});
  $("sourceLink").href=j.source_url||currentUrl;
  $("note").textContent=j.note;
  if(j.platform==="Instagram" && !(j.source||{}).hdr_available){
   $("note").textContent += " 请注意：当前认证状态或源站返回结果不包含 HDR；不要把本次文件当作 HDR。";
  }
  updateDownloadHref();
  $("result").classList.remove("hidden"); status("解析成功。已列出最高画质及可用分辨率。请直接点击绿色下载按钮。");
 }catch(e){
  status(e.name==="AbortError"?"解析超过90秒，服务器可能正在处理高负载任务，请稍后重试。":(e.message||"解析失败，请重试。"),true);
 }finally{clearTimeout(timeoutId);$("resolve").disabled=false}
};
$("formats").addEventListener("change",()=>{
 if(["4k60","uhd4k","uhd8k"].includes($("formats").value)){
  $("outputMode").value="source";
  const label=$("formats").value==="uhd8k"?"8K UHD":$("formats").value==="uhd4k"?"4K UHD":"4K 60FPS";
  $("note").textContent="已选择源站原生 "+label+"。已切换为原始源流模式，避免服务器重新编码造成画质损失或内存溢出。兼容的 H.264/HEVC 会优先无损封装为 MP4；若源编码为 AV1/VP9 等，可能保留原始容器，iPhone 不一定能直接播放。下载后请核对实际分辨率和 HDR 信息。";
 }
 updateDownloadHref();
});
$("outputMode").addEventListener("change",updateDownloadHref);
$("mediaType").addEventListener("change",updateDownloadHref);
$("thumb").onerror=()=>{$("thumb").style.visibility="hidden";};
