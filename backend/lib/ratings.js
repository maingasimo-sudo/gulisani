// Star ratings between buyers and sellers.
// A rating stays hidden until both people have rated, or 14 days have passed, so nobody can hit back.
const pool = require('../config/db');
const { days } = require('../config/catalog.json').ratings;

const VISIBLE = `r.removed_at IS NULL AND s.status = 'done' AND (s.created_at < DATE_SUB(NOW(), INTERVAL ${days} DAY)
  OR EXISTS (SELECT 1 FROM ratings o WHERE o.sale_id = r.sale_id AND o.rater_id <> r.rater_id))`;

// { userId: { stars: 4.8, count: 12 } }. Each person counts once, however often they trade together.
const ratingsFor = async (ids) => {
  const wanted = [...new Set(ids)];
  if (!wanted.length) return {};
  const [rows] = await pool.query(
    `SELECT rated_id, AVG(mine) AS stars, COUNT(*) AS count FROM (
       SELECT r.rated_id, r.rater_id, AVG(r.stars) AS mine FROM ratings r JOIN sales s ON s.id = r.sale_id
       WHERE r.rated_id IN (?) AND ${VISIBLE} GROUP BY r.rated_id, r.rater_id) t GROUP BY rated_id`, [wanted]);
  return Object.fromEntries(rows.map((r) => [r.rated_id, { stars: Math.round(Number(r.stars) * 10) / 10, count: Number(r.count) }]));
};

// What people most often praise: [{ tag, count }]
const praiseFor = async (id) => {
  const [rows] = await pool.query(
    `SELECT r.rater_id, r.tags FROM ratings r JOIN sales s ON s.id = r.sale_id WHERE r.rated_id = ? AND r.stars >= 4 AND ${VISIBLE}`, [id]);
  const people = {};
  for (const r of rows) for (const tag of JSON.parse(r.tags)) (people[tag] ||= new Set()).add(r.rater_id);
  return Object.entries(people).map(([tag, set]) => ({ tag, count: set.size })).sort((a, b) => b.count - a.count);
};

module.exports = { ratingsFor, praiseFor, VISIBLE };
