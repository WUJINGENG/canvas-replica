"use strict";(globalThis.rspackChunkplatform_xyq||=[]).push([[517680],{87987(e,a,i){i.d(a,{ImagePreview:()=>I}),i(402597);var t=i(213990),r=i(263159),n=i(695133),s=i(315345),l=i(411855),o=i(949539),d=i(312756),c=i(398578),g=i(342266),u=i(823713),p=i(102316),m=i(534856),v=i(316088),x=i(28099),b=i(62553),h=i(963337),f=i(478172);let k=f.Ay.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  color: var(--lvv-color-Text-text-level-3, #9ca3af);
  text-align: center;
`,y=f.Ay.button`
  padding: 8px 16px;
  background: var(--lvv-color-Brand-brand-level-1, #007bff);
  color: var(--lvv-color-White-WhiteStationary, #fff);
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  
  &:hover {
    background: var(--lvv-color-Brand-brand-level-2, #0056b3);
  }
`;var T=i(649866),R=i(123998),w=i(452525);let A=function(e){let a=arguments.length>1&&void 0!==arguments[1]?arguments[1]:2e3,[i,t]=(0,l.useState)(!1),r=(0,l.useRef)(null),n=(0,l.useCallback)(()=>{i||(r.current&&clearTimeout(r.current),t(!0),e?.(),r.current=setTimeout(()=>{t(!1),r.current=null},a))},[i,e,a]),s=(0,l.useCallback)(()=>{r.current&&(clearTimeout(r.current),r.current=null),t(!1)},[]);return(0,l.useEffect)(()=>()=>{r.current&&clearTimeout(r.current)},[]),{isLoading:i,handleClick:n,clearTimer:s}},E=e=>{let{onUpscale:a,onInpaint:i,onOutpaint:t,onEraser:n,onAddToChat:s,onRegenerate:o,onMakeVideo:g,lastRunId:u,lastPictureUniqueId:p}=e,{agUiKit:m}=(0,v.m)(),x=(0,l.useCallback)(e=>m.previewMethods?.canExecutePreviewAction?.({type:e})!==!1,[m.previewMethods]),b=(0,l.useCallback)(e=>{u&&p&&m.previewMethods?.onSetNextSubmitGuiRunExtra?.({...null!=e.generateType?{generateType:e.generateType}:{},guiName:e.guiName,lastRunId:u,lastPictureUniqueId:p})},[m.previewMethods,p,u]),h=(0,l.useCallback)(()=>{x("add_to_chat")&&s?.()},[x,s]),f=(0,l.useCallback)(()=>{x("regenerate")&&(b({generateType:"generate_more",guiName:"generate_similar"}),o?.())},[x,o,b]),k=(0,l.useCallback)(()=>{x("make_video")&&(b({guiName:"make_video",generateType:"transfer_to_video"}),g?.())},[x,g,b]),y=(0,l.useCallback)(()=>{x("upscale")&&(b({guiName:"upscale",generateType:"upscale"}),a())},[x,a,b]),T=A(h),E=A(f),I=A(k),C=A(y);return(0,r.jsxs)(w.nw,{children:[(0,r.jsxs)(w.PB,{onClick:T.handleClick,disabled:T.isLoading,children:[T.isLoading?(0,r.jsx)(R.Jlk,{size:20}):(0,r.jsx)(R.vux,{size:20}),(0,r.jsx)(w.qw,{children:d.K.t(c.A.COMMON.ACTION_ADD_TO_CHAT,{},"Add to chat")})]}),(0,r.jsxs)(w.PB,{onClick:E.handleClick,disabled:E.isLoading,children:[E.isLoading?(0,r.jsx)(R.Jlk,{size:20}):(0,r.jsx)(R.wO0,{size:20}),(0,r.jsx)(w.qw,{children:d.K.t(c.A.COMMON.ACTION_REGENERATE,{},"Regenerate")})]}),(0,r.jsxs)(w.PB,{onClick:I.handleClick,disabled:I.isLoading,title:"Make video",children:[I.isLoading?(0,r.jsx)(R.Jlk,{size:20}):(0,r.jsx)(R.dK9,{size:20}),(0,r.jsx)(w.qw,{children:d.K.t(c.A.PREVIEW.TOOL_MAKE_VIDEO,{},"Make video")})]}),(0,r.jsx)(w.eA,{}),(0,r.jsxs)(w.PB,{onClick:C.handleClick,disabled:C.isLoading,title:"Upscale",children:[C.isLoading?(0,r.jsx)(R.Jlk,{size:20}):(0,r.jsx)(R.US5,{size:20}),(0,r.jsx)(w.qw,{children:d.K.t(c.A.PREVIEW.TOOL_UPSCALE,{},"Upscale")})]})]})},I=e=>{let{resource:a,showEditToolbar:i=!0}=e,f=(0,l.useMemo)(()=>a?.detail&&(0,u.ue)(a.detail)?a.detail:null,[a]),{onReport:R,agUiKit:w}=(0,v.m)(),{workbenchManager:A,threadManager:I,chatInputManager:C}=w,N=f?.data.image.assetId??f?.data.image.uri??"",M=a.message.runId;if((0,l.useEffect)(()=>{f?.data.image.url&&(0,b.i)(f.data.image.url)},[f]),!f)return null;let P=(0,l.useMemo)(()=>(0,x.Q9)(f),[f]),O=(0,l.useCallback)(()=>{A.enterCustomPreview("inpaint",{image:f}),R("onAgentPreviewPageInpaint",{messageId:w.activePreviewManager.getCurrentPreviewMessageId(),imageUniqueId:f?.data.image.assetId??"",referenceId:f?.data.image.url??""})},[f]),S=(0,l.useCallback)(()=>{A.enterCustomPreview("eraser",{image:f}),R("onAgentPreviewPageErase",{messageId:w.activePreviewManager.getCurrentPreviewMessageId(),imageUniqueId:f?.data.image.assetId??"",referenceId:f?.data.image.url??""})},[f]),j=(0,l.useCallback)(()=>{A.enterCustomPreview("outpaint",{image:f}),R("onAgentPreviewPageOutpaint",{messageId:w.activePreviewManager.getCurrentPreviewMessageId(),imageUniqueId:f?.data.image.assetId??"",referenceId:f?.data.image.url??""})},[f]),$=(0,l.useCallback)(()=>{C.addPart({id:(0,s.bz)(),state:m.G.Success,part:f}),R("onAgentPreviewPageAddToChat",{messageId:w.activePreviewManager.getCurrentPreviewMessageId(),imageUniqueId:f?.data.image.assetId??"",referenceId:f?.data.image.url??""})},[f]),W=(0,l.useCallback)(()=>{if((0,h.T)(I))return void t.A.warning(d.K.t(c.A.COMMON.ACTION_REGENERATE_VIDEO,{},"Continue after the ongoing task is completed"));let e=(0,s.bz)();R("onUserActionRegenerate",{generateType:"generate_more",imageUniqueId:f?.data.image.assetId??"",messageId:w.activePreviewManager.getCurrentPreviewMessageId(),referenceId:f?.data.image.url??"",submitMethod:"regenerate",submitRunId:e}),I.sendUserMessage([f,(0,g.H)(d.K.t(c.A.AGENT_PROMPT.TOOL_REGENERATE_IMAGE,{},"Regenerate image")),(0,p.W3)(p.LC.ReplayGenerate)],{runId:e})},[f,I,R,w]),_=(0,l.useCallback)(()=>{(0,h.T)(I)?t.A.warning(d.K.t(c.A.COMMON.ACTION_REGENERATE_VIDEO,{},"Continue after the ongoing task is completed")):(I.sendUserMessage([f,(0,g.H)(d.K.t(c.A.AGENT_PROMPT.TOOL_MAKE_VIDEO,{},"Generate a Single-Shot Video"))]),R("onAgentPreviewPageMakeVideo",{generateType:"transfer_to_video",messageId:w.activePreviewManager.getCurrentPreviewMessageId(),imageUniqueId:f?.data.image.assetId??"",referenceId:f?.data.image.url??""}))},[f,I,R,w]),F=(0,l.useCallback)(()=>{(0,h.T)(I)?t.A.warning(d.K.t(c.A.COMMON.ACTION_REGENERATE_VIDEO,{},"Continue after the ongoing task is completed")):(I.sendUserMessage([f,(0,g.H)(d.K.t(c.A.AGENT_PROMPT.TOOL_UPSCALE,{},"Upscale This Image"))]),R("onAgentPreviewPageUpscale",{generateType:"upscale",messageId:w.activePreviewManager.getCurrentPreviewMessageId(),imageUniqueId:f?.data.image.assetId??"",referenceId:f?.data.image.url??""}))},[f,I,R,w]),{error:J,retry:Z}=function(e){let[a,i]=(0,l.useState)(void 0),t=(0,l.useCallback)(()=>{if(e){i(void 0);let a=new Image;a.onerror=()=>i(d.K.t(c.A.PREVIEW.IMAGE_LOAD_FAILED,{},"Image load failed")),a.crossOrigin="anonymous",a.src=(0,n.Z)(e+"?t="+Date.now(),null,{logType:"js.href/src",reportOnly:"false",blackConfig:"{}",configMode:"merge",isCloseSSRReport:!1,bid:"xiaoyunque_web",region:"cn",urlLimit:"-1",htmlLimit:"-1",isSaveValidUrl:!1,isRuntimeLog:!1,isDOMParser:!1,escapeRule:"escape-report",reportUrl:"https://mon.zijieapi.com/monitor_browser/collect/batch/security/?bid=xiaoyunque_web",htmlparserOptions:"{}",scmBranch:"-",scmName:"-",scmVersion:"-",webpackPluginVersion:"3.4.21",filename:"$ERJNWQy%kRP$EJo$jJSc1kyaz$hb%l5T$hkaF-zaHNXRE5D-%dSSFozWmpNMHBx$ERKT2RscEhWWFZa-m13d1dsZFJk$0l6%201T%1teHNZM2s1ZDJ*W$FuZ*hXRk-yWTBkR2FtRXlSbT$h$0%xMldWZ*pkR1J--TNSaE1td3d%RE5PZ$ZsN%9%Rmh$emxxWWpJe*QySXlO$3hp-mxKNlRESkdibHB-TlRCT$dFSj$Xb*hh-0ZwW$kzWmpNbXgx$2pKN*JFeFlRbmxh$0Zwd1dsa*pkR1J0-kd4a2$%bDNZMjFXTW1*WFZqTk1WMD%yWW01%2JHSn$$WFpo$np*b1dqSlZkR05J%214a2JXeHNaS*sxT%dNemFHa*pi$1F4WTNjO$BRPT0"})}},[e]);return(0,l.useEffect)(()=>{i(void 0)},[e]),{error:a,retry:t}}(P);if(J)return(0,r.jsxs)(k,{className:"ag-ui-single-image-editor-panel-error-container",children:[(0,r.jsx)("div",{children:d.K.t(c.A.PREVIEW.IMAGE_LOAD_FAILED,{},"Image load failed")}),(0,r.jsx)(y,{className:"ag-ui-single-image-editor-panel-retry-button",onClick:Z,children:d.K.t(c.A.COMMON.RETRY,{},"Retry")})]});let z="gif"===f.data.image.metadata.format;return P?(0,r.jsxs)(T.R_,{className:"ag-ui-single-image-editor-panel-preview-container",children:[(0,r.jsx)(T.Ul,{className:"ag-ui-single-image-editor-panel-preview-image",loader:(0,r.jsx)(o.j,{}),src:(0,n.Z)(P,null,{logType:"js.href/src",reportOnly:"false",blackConfig:"{}",configMode:"merge",isCloseSSRReport:!1,bid:"xiaoyunque_web",region:"cn",urlLimit:"-1",htmlLimit:"-1",isSaveValidUrl:!1,isRuntimeLog:!1,isDOMParser:!1,escapeRule:"escape-report",reportUrl:"https://mon.zijieapi.com/monitor_browser/collect/batch/security/?bid=xiaoyunque_web",htmlparserOptions:"{}",scmBranch:"-",scmName:"-",scmVersion:"-",webpackPluginVersion:"3.4.21",filename:"$ERJNWQy%kRP$EJo$jJSc1kyaz$hb%l5T$hkaF-zaHNXRE5D-%dSSFozWmpNMHBx$ERKT2RscEhWWFZa-m13d1dsZFJk$0l6%201T%1teHNZM2s1ZDJ*W$FuZ*hXRk-yWTBkR2FtRXlSbT$h$0%xMldWZ*pkR1J--TNSaE1td3d%RE5PZ$ZsN%9%Rmh$emxxWWpJe*QySXlO$3hp-mxKNlRESkdibHB-TlRCT$dFSj$Xb*hh-0ZwW$kzWmpNbXgx$2pKN*JFeFlRbmxh$0Zwd1dsa*pkR1J0-kd4a2$%bDNZMjFXTW1*WFZqTk1WMD%yWW01%2JHSn$$WFpo$np*b1dqSlZkR05J%214a2JXeHNaS*sxT%dNemFHa*pi$1F4WTNjO$BRPT0"}),crossOrigin:"anonymous",preview:!1}),i&&!z&&(0,r.jsx)(E,{onAddToChat:$,onRegenerate:W,onMakeVideo:_,onUpscale:F,onInpaint:O,onOutpaint:j,onEraser:S,lastRunId:M,lastPictureUniqueId:N})]}):(0,r.jsx)(T.xr,{className:"ag-ui-single-image-editor-panel-empty-state",children:(0,r.jsx)(o.j,{})})}},452525(e,a,i){i(69965);var t=i(40234),r=i(478172);let n=r.Ay.div.attrs({className:"ag-ui-image-edit-toolbar"})`
  position: absolute;
  bottom: 40px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  padding: var(--Spacing-Spacing-4, 4px) var(--Spacing-Spacing-12, 12px);
  justify-content: center;
  align-items: center;
  gap: var(--Spacing-Spacing-8, 8px);
  border-radius: var(--Radius-Radius-L-12, 12px);
  background: var(--lvv-color-Fill-background-level-1, #FFF);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.05);
  white-space: nowrap;
`,s=r.Ay.div.attrs({className:"ag-ui-image-edit-toolbar-btn"})`
  display: flex;
  padding: var(--Spacing-Spacing-8, 8px) var(--Spacing-Spacing-8, 8px);
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: var(--Spacing-Spacing-2, 2px);
  cursor: pointer;
  color: var(--lvv-color-text-icon-default-primary, #333);
`,l=r.Ay.span.attrs({className:"ag-ui-image-edit-toolbar-text"})`
  color: var(--lvv-color-text-icon-default-secondary, rgba(0, 0, 0, 0.60));
  font-size: 11px;
  font-style: normal;
  font-weight: 500;
  line-height: 18px;
  user-select: none;
`,o=(0,r.Ay)(t.A).attrs({className:"ag-ui-image-edit-toolbar-divider",type:"vertical"})`
  font-size: 16px;
  margin: 0 var(--Spacing-Spacing-4, 4px);
`;i.d(a,{},{PB:s,eA:o,nw:n,qw:l})},649866(e,a,i){var t=i(478172),r=i(120738);let n=t.Ay.div.attrs({className:"ag-ui-single-image-editor-panel-preview-global-container"})`
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px 24px 136px;
`;t.Ay.div`
  width: 100%;
  height: 100%;
  text-align: center;
  position: relative;
  &:before {
    content: "";
    width: 0;
    height: 100%;
    vertical-align: middle;
    display: inline-block;
  }
`,(0,t.Ay)(r.E)`
  max-width: 100%;
  max-height: 100%;
  display: inline-block;
  vertical-align: middle;
  user-select: none;
  cursor: grab;
  
  img {
    max-width: 100%;
    max-height: 100%;
    display: inline-block;
    vertical-align: middle;
    user-select: none;
    cursor: grab;
  }
  
  &.moving {
    cursor: grabbing;
    
    img {
      cursor: grabbing;
    }
  }
`,t.Ay.div`
  background-color: var(--lvv-color-Fill-transparency-Block, #232324);
  border-radius: 8px;
  display: flex;
  align-items: flex-start;
  padding: 4px 16px;
  position: absolute;
  bottom: 46px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2;
`,t.Ay.button`
  font-size: 14px;
  color: var(--lvv-color-White-WhiteStationary, #fff);
  border-radius: 6px;
  background-color: transparent;
  cursor: pointer;
  display: flex;
  align-items: center;
  margin-right: 0;
  transition: background 0.2s, color 0.2s;
  &:hover {
    background-color: var(--lvv-color-black-40, #333);
    color: var(--lvv-color-track-green, #00b96b);
  }
  &:disabled {
    color: var(--lvv-color-text-disable, #888);
    background-color: transparent;
    cursor: not-allowed;
  }
`,t.Ay.span`
  padding: 13px;
  line-height: 1;
`;let s=t.Ay.div`
  position: relative;
  width: 100%;
  height: 100%;
  padding: 0 12px 0 40px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
`,l=(0,t.Ay)(r.E)`
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;

  img {
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }
`,o=t.Ay.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 200px;
  color: var(--lvv-color-Text-text-level-3, #9ca3af);
  font-size: 14px;
`;i.d(a,{},{R_:n,Ul:l,oo:s,xr:o})},62553(e,a,i){function t(e){if(!e)return;let a=new Image;a.crossOrigin="anonymous",a.src=e}function r(e){e&&("u">typeof requestIdleCallback?requestIdleCallback(()=>t(e)):setTimeout(()=>t(e),0))}i.d(a,{N:()=>t,i:()=>r})}}]);