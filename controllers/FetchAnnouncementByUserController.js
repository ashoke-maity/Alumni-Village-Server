const { pool } = require('../config/db');

const fetchAnnouncementsByUser = async (req, res) => {
    try {
        // Fetch all active announcements targeted for users (target != 'admin' or target is NULL)
        const queryText = `
            SELECT * FROM alumni_village.admin_announcements 
            WHERE is_active = true AND (target != 'admin' OR target IS NULL)
            ORDER BY created_at DESC
        `;
        const result = await pool.query(queryText);
        
        // Map the rows to match expected frontend structure (id vs _id)
        const announcements = result.rows.map(row => {
            return {
                ...row,
                _id: row.announcement_id,
                id: row.announcement_id,
                title: row.title,
                content: row.content,
                link: row.link,
                createdAt: row.created_at,
                updatedAt: row.updated_at,
                isActive: row.is_active,
                target: row.target
            };
        });
        
        res.status(200).json({ data: announcements, announcements });
    } catch (error) {
        console.error("Fetch Announcements Error:", error);
        res.status(500).json({ message: 'Internal server error', data: [], announcements: [] });
    }
}

module.exports = fetchAnnouncementsByUser;