const url = chrome.runtime.getURL('js/page_finish.js')
const script = document.createElement('script')
script.src = url
document.head.appendChild(script)