import { $ } from "./net.js?v=4";
const q = new URLSearchParams(location.search);
const room = q.get("r");
if (q.has("host")) (await import("./host.js?v=4")).start();
else if (/^\d{5}$/.test(room ?? "")) (await import("./play.js?v=4")).start(room);
else {
  $("home").hidden = false;
  $("goHost").onclick = () => location.assign("?host");
  $("codeForm").onsubmit = (e) => {
    e.preventDefault();
    const c = $("code").value.trim();
    if (/^\d{5}$/.test(c)) location.assign("?r=" + c);
    else $("codeErr").textContent = "큰 화면에 보이는 숫자 5개를 넣어 주세요";
  };
}
