import { Link, NavLink, Outlet, Route, Routes } from 'react-router';
import Game from './App';

function Layout() {
  return (
    <>
      <nav className="nav">
        <NavLink to="/" end>ホーム</NavLink>
        <NavLink to="/play">プレイ</NavLink>
        <NavLink to="/how-to">遊び方</NavLink>
      </nav>
      <Outlet />
    </>
  );
}

function Home() {
  return (
    <main className="app">
      <h1>Tetris <small>on Amplify Hosting</small></h1>
      <p>画面遷移はブラウザ側(React Router)で行っています。</p>
      <p>
        <code>/play</code> や <code>/how-to</code> に移動したあとリロードすると、SPA フォールバックを
        設定していないため 404 になります。
      </p>
      <Link className="button" to="/play">プレイする</Link>
    </main>
  );
}

function HowTo() {
  return (
    <main className="app">
      <h1>遊び方</h1>
      <ul>
        <li>← → : 移動</li>
        <li>↑ または X : 回転</li>
        <li>↓ : ソフトドロップ(1マスごとに1点)</li>
        <li>Space : ハードドロップ(1マスごとに2点)</li>
        <li>P : 一時停止</li>
      </ul>
      <p>10ライン消すごとにレベルが上がり、落下が速くなります。</p>
    </main>
  );
}

export default function Pages() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="play" element={<Game />} />
        <Route path="how-to" element={<HowTo />} />
      </Route>
    </Routes>
  );
}
