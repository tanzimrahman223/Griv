const pool = require('../config/database');

async function findByUserId(userId) {
  const result = await pool.query(
    `SELECT id, user_id, name, address, latitude, longitude,
            verification_radius_meters, created_at, updated_at
     FROM gyms WHERE user_id = $1`,
    [userId],
  );
  return result.rows[0] || null;
}

async function create(userId, gym) {
  const result = await pool.query(
    `INSERT INTO gyms
      (user_id, name, address, latitude, longitude, verification_radius_meters)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [userId, gym.name, gym.address, gym.latitude, gym.longitude, gym.radius],
  );
  return result.rows[0];
}

async function update(gymId, userId, gym) {
  const result = await pool.query(
    `UPDATE gyms SET name = $3, address = $4, latitude = $5,
            longitude = $6, verification_radius_meters = $7
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    [gymId, userId, gym.name, gym.address, gym.latitude, gym.longitude, gym.radius],
  );
  return result.rows[0] || null;
}

module.exports = { findByUserId, create, update };
