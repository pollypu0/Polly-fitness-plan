import FitnessPlan from "./FitnessPlan";
import SharePage from "./SharePage";

// 链接里带 ?share=口令 时打开分享页（给爸爸看），否则是自己的 App
const shareToken = new URLSearchParams(window.location.search).get("share");

function App() {
  return shareToken ? <SharePage token={shareToken} /> : <FitnessPlan />;
}

export default App;
