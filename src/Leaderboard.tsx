import { useCallback, useEffect, useState } from 'react';
import { Authenticator } from '@aws-amplify/ui-react';
import { backendEnabled, getClient } from './amplifyClient';

interface Props {
  lastResult: { score: number; lines: number; level: number } | null;
}

interface Row {
  id: string;
  score: number;
  lines: number;
  owner?: string | null;
}

function Board({ lastResult, signOut }: Props & { signOut?: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await getClient().models.Score.list();
      setRows(
        [...data].sort((a, b) => b.score - a.score).slice(0, 10) as Row[],
      );
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => setSaved(false), [lastResult]);

  const save = async () => {
    if (!lastResult) return;
    try {
      await getClient().models.Score.create(lastResult);
      setSaved(true);
      await load();
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <div className="panel">
      <h3>ランキング</h3>
      <ol>
        {rows.map((r) => (
          <li key={r.id}>
            {r.score} 点 / {r.lines} ライン
          </li>
        ))}
      </ol>
      {lastResult && (
        <button onClick={save} disabled={saved}>
          {saved ? '保存しました' : `今回のスコア(${lastResult.score})を保存`}
        </button>
      )}
      {error && <p className="error">{error}</p>}
      <button onClick={signOut}>サインアウト</button>
    </div>
  );
}

export default function Leaderboard({ lastResult }: Props) {
  if (!backendEnabled) {
    return (
      <div className="panel">
        <h3>ランキング</h3>
        <p className="hint">
          バックエンド未接続です。<code>npx ampx sandbox</code> を実行すると
          <code>amplify_outputs.json</code> が生成され、ログインとスコア保存が有効になります。
        </p>
      </div>
    );
  }
  return (
    <Authenticator>
      {({ signOut }) => <Board lastResult={lastResult} signOut={signOut} />}
    </Authenticator>
  );
}
