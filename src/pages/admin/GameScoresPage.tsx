import { useEffect, useState } from 'react';
import Spinner from '../../components/Spinner';
import { fetchGameScores, GameScore, watch } from '../../lib/data';

const LEVELS = ["Je t'aime", "Je t'aime beaucoup", 'Passionnément', 'À la folie'];

/** Scores des parties du jeu « La Tournée Son Cadeau », du meilleur au moins bon. */
const GameScoresPage = () => {
  const [scores, setScores] = useState<GameScore[] | null>(null);
  const [error, setError] = useState('');

  useEffect(
    () =>
      watch('scores', fetchGameScores, setScores, {
        onError: (err) => {
          setScores([]);
          setError(`Chargement impossible : ${err instanceof Error ? err.message : err}`);
        },
      }),
    [],
  );

  if (scores === null) return <Spinner />;
  const players = new Set(scores.map((score) => score.userId || score.playerName)).size;
  const members = scores.filter((score) => score.userId).length;

  return (
    <div className="space-y-6">
      {error && <p className="alert alert-error">{error}</p>}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ['Parties jouées', scores.length],
          ['Joueurs différents', players],
          ['Parties de clients connectés', members],
          ['Meilleur score', scores[0]?.score ?? 0],
        ].map(([label, value]) => (
          <div key={label} className="card p-4">
            <p className="text-xs text-gray-500">{label}</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        {scores.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">Aucune partie enregistrée pour le moment.</p>
        ) : (
          <table className="data-table data-table-stack">
            <thead>
              <tr>
                <th>Joueur</th>
                <th>Localisation</th>
                <th>Score</th>
                <th>Surprises</th>
                <th>Niveau atteint</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {scores.map((score, index) => (
                <tr key={score.id}>
                  <td className="stack-head">
                    <span className="mr-2 text-gray-400">{index + 1}.</span>
                    <span className="font-medium text-gray-900">{score.playerName}</span>{' '}
                    <span className={`badge ${score.userId ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                      {score.userId ? 'Client' : 'Visiteur'}
                    </span>
                  </td>
                  <td data-label="Localisation">{score.location || '—'}</td>
                  <td data-label="Score" className="font-semibold">{score.score}</td>
                  <td data-label="Surprises">{score.delivered}</td>
                  <td data-label="Niveau atteint">{LEVELS[score.level - 1] || score.level}</td>
                  <td data-label="Date" className="whitespace-nowrap">
                    {new Date(score.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {scores.length === 500 && <p className="text-center text-xs text-gray-500">Les 500 meilleures parties sont affichées.</p>}
    </div>
  );
};

export default GameScoresPage;
