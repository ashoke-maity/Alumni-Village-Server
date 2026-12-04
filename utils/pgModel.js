const { pool } = require('../config/db');

const tableColumnsCache = {};

async function getTableColumns(tableName) {
  if (tableColumnsCache[tableName]) {
    return tableColumnsCache[tableName];
  }
  try {
    const res = await pool.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_schema = 'alumni_village' AND table_name = $1
    `, [tableName]);
    const columnsMap = new Map();
    res.rows.forEach(row => {
      columnsMap.set(row.column_name, row.data_type);
    });
    tableColumnsCache[tableName] = columnsMap;
    return columnsMap;
  } catch (err) {
    console.error(`Failed to fetch columns for table ${tableName}:`, err.message);
    return new Map();
  }
}

function coerceValue(val, colType) {
  if (val === "" && colType && (
    colType.includes('date') || 
    colType.includes('time') || 
    colType.includes('int') || 
    colType.includes('numeric') || 
    colType.includes('double') || 
    colType.includes('real') ||
    colType.includes('boolean')
  )) {
    return null;
  }
  return val;
}

const dbToModelMap = {
  // Common
  created_at: 'createdAt',
  updated_at: 'updatedAt',
  
  // User
  user_id: '_id',
  first_name: 'FirstName',
  last_name: 'LastName',
  email: 'Email',
  password: 'Password',
  plain_password: 'plainPassword',
  email_verified: 'emailVerified',
  phone_verified: 'phoneVerified',
  role: 'Role',
  is_google_user: 'isGoogleUser',
  profile_image: 'profileImage',
  phone_number: 'phoneNumber',
  country_code: 'countryCode',
  college_name: 'collegeName',
  year_of_passout: 'yearOfPassout',
  college_status: 'collegeStatus',
  starting_year: 'startingYear',
  alternate_email: 'alternateEmail',
  current_address: 'currentAddress',
  permanent_address: 'permanentAddress',
  linkedin: 'linkedIn',
  technical_skills: 'technicalSkills',
  soft_skills: 'softSkills',
  domain_expertise: 'domainExpertise',
  roll_number: 'rollNumber',
  current_year: 'currentYear',
  internship_experience: 'internshipExperience',
  looking_for: 'lookingFor',
  emergency_contact_name: 'emergencyContactName',
  emergency_contact_number: 'emergencyContactNumber',
  emergency_contact_relationship: 'emergencyContactRelationship',
  current_job_status: 'currentJobStatus',
  company_name: 'companyName',
  job_title: 'jobTitle',
  office_location: 'officeLocation',
  employment_type: 'employmentType',
  startup_name: 'startupName',
  startup_role: 'startupRole',
  startup_website: 'startupWebsite',
  startup_domain: 'startupDomain',
  university_name: 'universityName',
  university_country: 'universityCountry',
  higher_studies_course: 'higherStudiesCourse',
  thesis_area: 'thesisArea',
  available_for: 'availableFor',
  professional_summary: 'professionalSummary',
  college_achievements: 'collegeAchievements',
  employee_id: 'employeeId',
  highest_qualification: 'highestQualification',
  office_room_number: 'officeRoomNumber',
  consultation_hours: 'consultationHours',
  subjects_taught: 'subjectsTaught',
  areas_of_expertise: 'areasOfExpertise',
  research_publications: 'researchPublications',
  books_authored: 'booksAuthored',
  projects_guided: 'projectsGuided',
  funded_projects: 'fundedProjects',
  research_interests: 'researchInterests',
  professional_memberships: 'professionalMemberships',
  profile_setup_complete: 'profileSetupComplete',
  follow_requests: 'followRequests',
  token_version: 'tokenVersion',
  is_banned: 'isBanned',
  banned_reason: 'bannedReason',
  banned_at: 'bannedAt',
  banned_by_id: 'bannedById',
  banned_by_role: 'bannedByRole',
  banned_by_name: 'bannedByName',

  // Admin
  admin_id: '_id',
  admin_code: 'AdminID',
  use_email_login: 'useEmailLogin',
  reset_token: 'resetToken',
  reset_token_expiry: 'resetTokenExpiry',
  is_online: 'isOnline',

  // Super Admin
  super_admin_id: '_id',
  last_seen: 'lastSeen',

  // Jobs
  job_id: '_id',
  job_title: 'jobTitle',
  job_type: 'jobType',
  posted_by_admin: 'postedByAdmin',

  // Events
  event_id: '_id',
  event_name: 'eventName',
  event_date: 'eventDate',
  event_location: 'eventLocation',
  event_description: 'eventDescription',
  event_summary: 'eventSummary',
  media_url: 'mediaUrl',
  media_public_id: 'mediaPublicId',
  media_resource_type: 'mediaResourceType',

  // Stories
  story_id: '_id',
  story_body: 'storyBody',

  // Announcements
  announcement_id: '_id',
  is_active: 'isActive',
  developer_id: 'developerId',
  admin_id: 'adminId',
  target: 'target',

  // Invitations
  admin_invitation_id: '_id',
  user_invitation_id: '_id',
  invited_by: 'invitedBy',
  expires_at: 'expiresAt',
  accepted_at: 'acceptedAt',
  graduation_year: 'graduationYear',
  admission_year: 'admissionYear',

  // Posts
  post_id: '_id',
  post_type: 'postType',
  job_details: 'jobDetails',
  event_details: 'eventDetails',
  donation_details: 'donationDetails',

  // Comments
  comment_id: '_id',
  reply_id: '_id',
  
  // Messages
  message_id: '_id',
  message_type: 'messageType',
  file_url: 'fileUrl',
  file_name: 'fileName',
  is_read: 'isRead',
  is_deleted: 'isDeleted',
  deleted_by: 'deletedBy',

  // Notifications
  notification_id: '_id',
};

const modelToDbMap = {};
for (const key in dbToModelMap) {
  modelToDbMap[dbToModelMap[key].toLowerCase()] = key;
}

function toDbColumn(modelKey) {
  if (modelKey === '_id' || modelKey === 'id') return 'PRIMARY_KEY_PLACEHOLDER';
  const lowerKey = modelKey.toLowerCase();
  if (modelToDbMap[lowerKey]) return modelToDbMap[lowerKey];
  return modelKey
    .replace(/^[A-Z]/, (c) => c.toLowerCase())
    .replace(/([A-Z])/g, "_$1")
    .toLowerCase();
}

function mapRow(row, tableName, primaryKeyName) {
  if (!row) return null;
  const model = {};
  for (const key in row) {
    let modelKey;
    if (primaryKeyName && key === primaryKeyName) {
      modelKey = '_id';
    } else if (key === 'user_id' && primaryKeyName !== 'user_id') {
      modelKey = 'userId';
    } else if (key === 'admin_id' && primaryKeyName !== 'admin_id') {
      modelKey = 'adminId';
    } else if (tableName === 'super_admins' && key === 'developer_id') {
      modelKey = 'DeveloperID';
    } else if (key === 'developer_id' && primaryKeyName !== 'developer_id') {
      modelKey = 'developerId';
    } else if (key === 'job_id' && primaryKeyName !== 'job_id') {
      modelKey = 'jobId';
    } else if (key === 'event_id' && primaryKeyName !== 'event_id') {
      modelKey = 'eventId';
    } else if (key === 'story_id' && primaryKeyName !== 'story_id') {
      modelKey = 'storyId';
    } else if (key === 'post_id' && primaryKeyName !== 'post_id') {
      modelKey = 'postId';
    } else if (key === 'announcement_id' && primaryKeyName !== 'announcement_id') {
      modelKey = 'announcementId';
    } else if (key === 'comment_id' && primaryKeyName !== 'comment_id') {
      modelKey = 'commentId';
    } else if (key === 'message_id' && primaryKeyName !== 'message_id') {
      modelKey = 'messageId';
    } else if (key === 'notification_id' && primaryKeyName !== 'notification_id') {
      modelKey = 'notificationId';
    } else {
      modelKey = dbToModelMap[key] || key;
    }
    
    model[modelKey] = row[key];
    
    // Create camelCase/PascalCase aliases dynamically
    if (modelKey.length > 0) {
      const firstChar = modelKey.charAt(0);
      const isUpper = firstChar === firstChar.toUpperCase();
      const aliasKey = isUpper 
        ? firstChar.toLowerCase() + modelKey.slice(1)
        : firstChar.toUpperCase() + modelKey.slice(1);
      
      if (aliasKey !== modelKey) {
        model[aliasKey] = row[key];
      }
    }
  }
  if (model._id) {
    model.id = model._id;
  }
  return model;
}

const relationsConfig = {
  'events': {
    likes: { table: 'event_likes', foreignKey: 'event_id', targetKey: 'user_id', type: 'many' },
    savedBy: { table: 'event_saved_by', foreignKey: 'event_id', targetKey: 'user_id', type: 'many' },
    comments: { table: 'event_comments', foreignKey: 'event_id', type: 'comments' }
  },
  'stories': {
    likes: { table: 'story_likes', foreignKey: 'story_id', targetKey: 'user_id', type: 'many' },
    savedBy: { table: 'story_saved_by', foreignKey: 'story_id', targetKey: 'user_id', type: 'many' },
    comments: { table: 'story_comments', foreignKey: 'story_id', type: 'comments' }
  },
  'admin_jobs': {
    likes: { table: 'event_likes', foreignKey: 'event_id', targetKey: 'user_id', type: 'mock' }, // jobs don't have likes table, mock it
    savedBy: { table: 'admin_job_saved_by', foreignKey: 'job_id', targetKey: 'user_id', type: 'many' },
    comments: { table: 'admin_job_comments', foreignKey: 'job_id', type: 'comments' }
  },
  'posts': {
    likes: { table: 'post_likes', foreignKey: 'post_id', targetKey: 'user_id', type: 'many' },
    savedBy: { table: 'post_saved_by', foreignKey: 'post_id', targetKey: 'user_id', type: 'many' },
    comments: { table: 'post_comments', foreignKey: 'post_id', type: 'comments' }
  },
  'admin_announcements': {
    savedBy: { table: 'admin_announcement_saved_by', foreignKey: 'announcement_id', targetKey: 'user_id', type: 'many' }
  }
};

async function loadRelations(tableName, recordId, targetObj) {
  const config = relationsConfig[tableName];
  
  // Set defaults
  targetObj.likes = targetObj.likes || [];
  targetObj.likes.pull = function(val) {
    const idx = this.indexOf(val);
    if (idx > -1) this.splice(idx, 1);
  };
  targetObj.savedBy = targetObj.savedBy || [];
  targetObj.savedBy.pull = function(val) {
    const idx = this.indexOf(val);
    if (idx > -1) this.splice(idx, 1);
  };
  targetObj.comments = targetObj.comments || [];
  targetObj.comments.id = function(id) {
    return this.find(c => String(c._id || c.commentId || c.comment_id) === String(id));
  };

  if (!config) return;

  for (const field in config) {
    const rel = config[field];
    if (rel.type === 'many') {
      const res = await pool.query(
        `SELECT "${rel.targetKey}" FROM alumni_village.${rel.table} WHERE "${rel.foreignKey}" = $1`,
        [recordId]
      );
      const arr = res.rows.map(r => r[rel.targetKey]);
      arr.pull = targetObj[field].pull;
      targetObj[field] = arr;
    } else if (rel.type === 'comments') {
      const res = await pool.query(
        `SELECT * FROM alumni_village.${rel.table} WHERE "${rel.foreignKey}" = $1 ORDER BY created_at ASC`,
        [recordId]
      );
      const arr = res.rows.map(row => {
        const comment = mapRow(row, rel.table, 'comment_id');
        comment.replies = comment.replies || [];
        comment.replies.id = function(id) {
          return this.find(r => String(r._id || r.replyId || r.reply_id) === String(id));
        };
        comment.replies.pull = function(id) {
          const idx = this.findIndex(r => String(r._id || r.replyId || r.reply_id) === String(id));
          if (idx > -1) this.splice(idx, 1);
        };
        for (const reply of comment.replies) {
          reply.likes = reply.likes || [];
        }
        comment.likes = comment.likes || [];
        comment.likes.pull = function(val) {
          const idx = this.indexOf(val);
          if (idx > -1) this.splice(idx, 1);
        };
        return comment;
      });
      arr.id = targetObj[field].id;
      targetObj[field] = arr;
    }
  }
}

async function saveRelations(tableName, recordId, targetObj) {
  const config = relationsConfig[tableName];
  if (!config) return;

  for (const field in config) {
    const rel = config[field];
    const currentArray = targetObj[field] || [];

    if (rel.type === 'many') {
      const res = await pool.query(
        `SELECT "${rel.targetKey}" FROM alumni_village.${rel.table} WHERE "${rel.foreignKey}" = $1`,
        [recordId]
      );
      const existing = res.rows.map(r => String(r[rel.targetKey]));
      const current = currentArray.map(v => String(v));

      for (const val of current) {
        if (!existing.includes(val)) {
          await pool.query(
            `INSERT INTO alumni_village.${rel.table} ("${rel.foreignKey}", "${rel.targetKey}") VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [recordId, val]
          );
        }
      }

      for (const val of existing) {
        if (!current.includes(val)) {
          await pool.query(
            `DELETE FROM alumni_village.${rel.table} WHERE "${rel.foreignKey}" = $1 AND "${rel.targetKey}" = $2`,
            [recordId, val]
          );
        }
      }
    } else if (rel.type === 'comments') {
      const res = await pool.query(
        `SELECT comment_id FROM alumni_village.${rel.table} WHERE "${rel.foreignKey}" = $1`,
        [recordId]
      );
      const existing = res.rows.map(r => String(r.comment_id));
      const current = currentArray.map(c => String(c._id || c.commentId || c.comment_id));

      for (const comment of currentArray) {
        const id = comment._id || comment.commentId || comment.comment_id;
        if (!id || !existing.includes(String(id))) {
          const uuid = id || require('crypto').randomUUID();
          await pool.query(
            `INSERT INTO alumni_village.${rel.table} (comment_id, "${rel.foreignKey}", user_id, text, created_at, likes)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [uuid, recordId, comment.userId || comment.user_id, comment.text, comment.createdAt || new Date(), comment.likes || []]
          );
        } else {
          console.log("UPDATING comment in DB, id:", id);
          console.log("comment.text:", comment.text);
          console.log("comment.replies to save:", comment.replies);
          const repliesStr = JSON.stringify(comment.replies || []);
          console.log("serialized replies:", repliesStr);
          await pool.query(
            `UPDATE alumni_village.${rel.table}
             SET text = $1, likes = $2, replies = $3
             WHERE comment_id = $4`,
            [comment.text, comment.likes || [], repliesStr, id]
          );
        }
      }

      for (const id of existing) {
        if (!current.includes(id)) {
          await pool.query(
            `DELETE FROM alumni_village.${rel.table} WHERE comment_id = $1`,
            [id]
          );
        }
      }
    }
  }
}

function buildWhereClause(query, primaryKeyName, tableName) {
  const clauses = [];
  const values = [];

  if (!query || typeof query !== 'object') {
    return { clauses, values };
  }

  const config = tableName ? relationsConfig[tableName] : null;

  for (const key in query) {
    const value = query[key];

    // Check if key is a relation
    if (config && config[key]) {
      const rel = config[key];
      if (rel.type === 'many') {
        const nextIndex = values.length + 1;
        if (value && typeof value === 'object' && value.$in) {
          values.push(value.$in);
          clauses.push(`"${primaryKeyName}" IN (SELECT "${rel.foreignKey}" FROM alumni_village.${rel.table} WHERE "${rel.targetKey}" = ANY($${nextIndex}))`);
        } else {
          values.push(value);
          clauses.push(`"${primaryKeyName}" IN (SELECT "${rel.foreignKey}" FROM alumni_village.${rel.table} WHERE "${rel.targetKey}" = $${nextIndex})`);
        }
        continue;
      }
    }

    const colName = key === '_id' || key === 'id' ? primaryKeyName : (modelToDbMap[key] || toDbColumn(key));

    if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
      const entries = Object.entries(value);
      if (entries.length === 1 && entries[0][0].startsWith('$')) {
        const [operator, operatorValue] = entries[0];
        const nextIndex = values.length + 1;

        switch (operator) {
          case '$ne':
            values.push(operatorValue);
            clauses.push(`"${colName}" <> $${nextIndex}`);
            break;
          case '$gt':
            values.push(operatorValue);
            clauses.push(`"${colName}" > $${nextIndex}`);
            break;
          case '$gte':
            values.push(operatorValue);
            clauses.push(`"${colName}" >= $${nextIndex}`);
            break;
          case '$lt':
            values.push(operatorValue);
            clauses.push(`"${colName}" < $${nextIndex}`);
            break;
          case '$lte':
            values.push(operatorValue);
            clauses.push(`"${colName}" <= $${nextIndex}`);
            break;
          case '$in':
            values.push(Array.isArray(operatorValue) ? operatorValue : [operatorValue]);
            clauses.push(`"${colName}" = ANY($${nextIndex})`);
            break;
          case '$nin':
            values.push(Array.isArray(operatorValue) ? operatorValue : [operatorValue]);
            clauses.push(`NOT ("${colName}" = ANY($${nextIndex}))`);
            break;
          default:
            values.push(operatorValue);
            clauses.push(`"${colName}" = $${nextIndex}`);
            break;
        }
        continue;
      }
    }

    values.push(value);
    clauses.push(`"${colName}" = $${values.length}`);
  }

  return { clauses, values };
}

class QueryChain {
  constructor(promise, modelClass) {
    this.promise = promise;
    this.modelClass = modelClass;
    this.populatePaths = [];
  }

  populate(path, selectFields) {
    if (typeof path === 'object' && path !== null) {
      this.populatePaths.push(path);
    } else {
      this.populatePaths.push({ path, selectFields });
    }
    return this;
  }

  select(fields) { return this; }
  sort(by) { return this; }
  limit(n) { return this; }
  skip(n) { return this; }
  lean() { return this; }

  async then(onfulfilled, onrejected) {
    try {
      let result = await this.promise;
      if (result) {
        if (Array.isArray(result)) {
          for (let i = 0; i < result.length; i++) {
            result[i] = await this._resolvePopulates(result[i]);
          }
        } else {
          result = await this._resolvePopulates(result);
        }
      }
      return onfulfilled ? onfulfilled(result) : result;
    } catch (err) {
      if (onrejected) return onrejected(err);
      throw err;
    }
  }

  async _resolvePopulates(record) {
    if (!record) return record;
    for (const pop of this.populatePaths) {
      const path = pop.path;
      if (!path) continue;
      
      const parts = path.split('.');
      await resolveNestedPath(record, parts, 0);
    }
    return record;
  }
}

async function resolveNestedPath(record, parts, index) {
  if (!record) return;
  const currentKey = parts[index];
  const isLast = index === parts.length - 1;

  if (Array.isArray(record)) {
    for (const item of record) {
      await resolveNestedPath(item, parts, index);
    }
    return;
  }

  const value = record[currentKey];
  if (!value) return;

  if (isLast) {
    let targetModel = null;
    if (currentKey === 'userId' || currentKey === 'user' || currentKey === 'likes' || currentKey === 'followers' || currentKey === 'following') {
      targetModel = require('../models/userModel');
    } else if (currentKey === 'postedByAdmin' || currentKey === 'adminId' || currentKey === 'admin' || currentKey === 'invitedBy') {
      targetModel = require('../models/adminModel');
    } else if (currentKey === 'postedByDeveloper') {
      targetModel = require('../models/developerModel');
    }

    if (!targetModel) return;

    if (Array.isArray(value)) {
      const resolvedList = [];
      for (const id of value) {
        if (id && typeof id === 'object') {
          resolvedList.push(id);
        } else if (id && typeof id === 'string') {
          const item = await targetModel.findById(id);
          if (item) resolvedList.push(item);
        }
      }
      record[currentKey] = resolvedList;
    } else if (value && typeof value === 'object') {
      // Already resolved/populated
    } else if (value && typeof value === 'string') {
      const item = await targetModel.findById(value);
      if (item) record[currentKey] = item;
    }
  } else {
    await resolveNestedPath(value, parts, index + 1);
  }
}

function createPgModel(tableName, primaryKeyName) {
  return class Model {
    constructor(instanceData = {}) {
      this._values = {};
      
      for (const key in instanceData) {
        if (key === 'likes' || key === 'comments' || key === 'savedBy') {
          this[key] = instanceData[key];
          continue;
        }
        
        this._values[key] = instanceData[key];
        
        const firstChar = key.charAt(0);
        const isUpper = firstChar === firstChar.toUpperCase();
        const aliasKey = isUpper 
          ? firstChar.toLowerCase() + key.slice(1)
          : firstChar.toUpperCase() + key.slice(1);

        if (!(key in this)) {
          Object.defineProperty(this, key, {
            get: () => this._values[key],
            set: (val) => {
              this._values[key] = val;
              if (aliasKey !== key) {
                this._values[aliasKey] = val;
              }
            },
            enumerable: true,
            configurable: true
          });
        }
        
        if (aliasKey !== key && !(aliasKey in this)) {
          this._values[aliasKey] = instanceData[key];
          Object.defineProperty(this, aliasKey, {
            get: () => this._values[aliasKey],
            set: (val) => {
              this._values[aliasKey] = val;
              this._values[key] = val;
            },
            enumerable: true,
            configurable: true
          });
        }
      }
      
      if (tableName === 'users') {
        this.Role = this.Role || 'user';
      }
      
      // Auto-initialize arrays and pull/id helpers
      this.likes = this.likes || [];
      this.likes.pull = function(val) {
        const idx = this.indexOf(val);
        if (idx > -1) this.splice(idx, 1);
      };
      this.savedBy = this.savedBy || [];
      this.savedBy.pull = function(val) {
        const idx = this.indexOf(val);
        if (idx > -1) this.splice(idx, 1);
      };
      this.comments = this.comments || [];
      this.comments.id = function(id) {
        return this.find(c => String(c._id || c.commentId || c.comment_id) === String(id));
      };
    }

    toObject() {
      // Return a plain copy of the instance properties, excluding helper functions
      const copy = {};
      for (const key in this) {
        if (typeof this[key] !== 'function') {
          copy[key] = this[key];
        }
      }
      return copy;
    }

    async populate(path, selectFields) {
      const populatePaths = [];
      if (typeof path === 'object' && path !== null) {
        populatePaths.push(path);
      } else {
        populatePaths.push({ path, selectFields });
      }

      for (const pop of populatePaths) {
        const p = pop.path;
        if (!p) continue;

        const parts = p.split('.');
        await resolveNestedPath(this, parts, 0);
      }
      return this;
    }

    async save() {
      // Fetch valid database columns for the table to filter out non-existent fields
      const validColumns = await getTableColumns(tableName);
      const idValue = this._id || this.id;

      // Auto-generate IDs/Codes only when inserting new Admin/Developer records
      if (!idValue && tableName === 'admins' && !this.AdminID) {
        const lastAdmin = await pool.query(`SELECT admin_code FROM alumni_village.admins ORDER BY created_at DESC LIMIT 1`);
        let nextNumber = 1;
        if (lastAdmin.rows.length > 0 && lastAdmin.rows[0].admin_code) {
          const lastNum = parseInt(lastAdmin.rows[0].admin_code.replace("ADM", ""));
          if (!isNaN(lastNum)) nextNumber = lastNum + 1;
        }
        this.AdminID = `ADM${String(nextNumber).padStart(3, "0")}`;
      }

      if (!idValue && tableName === 'super_admins' && !this.DeveloperID) {
        const lastDev = await pool.query(`SELECT developer_id FROM alumni_village.super_admins ORDER BY created_at DESC LIMIT 1`);
        let nextNumber = 1;
        if (lastDev.rows.length > 0 && lastDev.rows[0].developer_id) {
          const lastNum = parseInt(lastDev.rows[0].developer_id.replace("DEV", ""));
          if (!isNaN(lastNum)) nextNumber = lastNum + 1;
        }
        this.DeveloperID = `DEV${String(nextNumber).padStart(3, "0")}`;
      }

      const columns = [];
      const values = [];
      const placeholders = [];
      const seenInsertColumns = new Set();
      
      for (const key in this) {
        if (key === 'likes' || key === 'comments' || key === 'savedBy') continue;
        const colName = key === '_id' || key === 'id' ? primaryKeyName : (modelToDbMap[key] || toDbColumn(key));
        if (colName === 'PRIMARY_KEY_PLACEHOLDER') continue;
        
        if ((key === '_id' || key === 'id') && !this[key]) continue;

        // Skip any fields that don't exist as columns in the database table
        if (validColumns.size > 0 && !validColumns.has(colName) && colName !== primaryKeyName) continue;

        if (seenInsertColumns.has(colName)) {
          const idx = columns.indexOf(`"${colName}"`);
          if (idx > -1) {
            const prevValue = values[idx];
            if (this[key] !== undefined && (this[key] !== null || prevValue === null)) {
              values[idx] = coerceValue(this[key], validColumns.get(colName));
            }
          }
          continue;
        }

        seenInsertColumns.add(colName);
        columns.push(`"${colName}"`);
        values.push(coerceValue(this[key], validColumns.get(colName)));
        placeholders.push(`$${values.length}`);
      }

      let queryText = '';
      
      if (idValue) {
        const setClauses = [];
        const updateValues = [];
        const seenUpdateColumns = new Set();
        
        for (const key in this) {
          if (key === '_id' || key === 'id' || key === 'likes' || key === 'comments' || key === 'savedBy') continue;
          const colName = modelToDbMap[key.toLowerCase()] || toDbColumn(key);

          // Skip any fields that don't exist as columns in the database table
          if (validColumns.size > 0 && !validColumns.has(colName)) continue;
          
          if (seenUpdateColumns.has(colName)) {
            const idx = setClauses.findIndex(clause => clause.startsWith(`"${colName}"`));
            if (idx > -1) {
              const prevValue = updateValues[idx];
              if (this[key] !== undefined && (this[key] !== null || prevValue === null)) {
                updateValues[idx] = coerceValue(this[key], validColumns.get(colName));
              }
            }
            continue;
          }

          seenUpdateColumns.add(colName);
          updateValues.push(coerceValue(this[key], validColumns.get(colName)));
          setClauses.push(`"${colName}" = $${updateValues.length}`);
        }
        updateValues.push(idValue);
        queryText = `UPDATE alumni_village.${tableName} SET ${setClauses.join(', ')} WHERE "${primaryKeyName}" = $${updateValues.length} RETURNING *`;
        
        const res = await pool.query(queryText, updateValues);
        const mapped = mapRow(res.rows[0], tableName, primaryKeyName);
        Object.assign(this, mapped);
        
        // Save relations
        await saveRelations(tableName, idValue, this);
        return this;
      } else {
        const uuid = require('crypto').randomUUID();
        columns.push(`"${primaryKeyName}"`);
        values.push(uuid);
        placeholders.push(`$${values.length}`);

        queryText = `INSERT INTO alumni_village.${tableName} (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`;
        const res = await pool.query(queryText, values);
        const mapped = mapRow(res.rows[0], tableName, primaryKeyName);
        Object.assign(this, mapped);

        // Save relations
        await saveRelations(tableName, uuid, this);
        return this;
      }
    }

    static findOne(query) {
      const promise = (async () => {
        const { clauses, values } = buildWhereClause(query, primaryKeyName, tableName);
        const wherePart = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
        const queryText = `SELECT * FROM alumni_village.${tableName} ${wherePart} LIMIT 1`;
        const res = await pool.query(queryText, values);
        if (res.rows.length === 0) return null;
        
        const instance = new this(mapRow(res.rows[0], tableName, primaryKeyName));
        const recordId = instance._id || instance.id;
        await loadRelations(tableName, recordId, instance);
        return instance;
      })();
      return new QueryChain(promise, this);
    }

    static findById(id) {
      return this.findOne({ _id: id });
    }

    static find(query = {}) {
      const promise = (async () => {
        const { clauses, values } = buildWhereClause(query, primaryKeyName, tableName);
        const wherePart = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
        const queryText = `SELECT * FROM alumni_village.${tableName} ${wherePart}`;
        const res = await pool.query(queryText, values);
        
        const instances = res.rows.map(row => new this(mapRow(row, tableName, primaryKeyName)));
        for (const inst of instances) {
          const recordId = inst._id || inst.id;
          await loadRelations(tableName, recordId, inst);
        }
        return instances;
      })();
      return new QueryChain(promise, this);
    }

    static findOneAndUpdate(query, update, options = {}) {
      const promise = (async () => {
        const record = await this.findOne(query);
        if (!record) {
          return null;
        }
        
        const updateData = update.$set || update;
        for (const key in updateData) {
          record[key] = updateData[key];
        }
        await record.save();
        return record;
      })();
      return new QueryChain(promise, this);
    }

    static findByIdAndUpdate(id, update, options = {}) {
      return this.findOneAndUpdate({ _id: id }, update, options);
    }

    static findOneAndDelete(query) {
      const promise = (async () => {
        const record = await this.findOne(query);
        if (!record) return null;
        const idValue = record._id || record.id;
        await pool.query(`DELETE FROM alumni_village.${tableName} WHERE "${primaryKeyName}" = $1`, [idValue]);
        return record;
      })();
      return new QueryChain(promise, this);
    }

    static findByIdAndDelete(id) {
      return this.findOneAndDelete({ _id: id });
    }

    static deleteMany(query = {}) {
      const promise = (async () => {
        const { clauses, values } = buildWhereClause(query, primaryKeyName, tableName);
        const wherePart = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
        const queryText = `DELETE FROM alumni_village.${tableName} ${wherePart}`;
        const res = await pool.query(queryText, values);
        return { deletedCount: res.rowCount };
      })();
      return new QueryChain(promise, this);
    }

    static countDocuments(query = {}) {
      const promise = (async () => {
        const { clauses, values } = buildWhereClause(query, primaryKeyName, tableName);
        const wherePart = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
        const queryText = `SELECT COUNT(*)::int as count FROM alumni_village.${tableName} ${wherePart}`;
        const res = await pool.query(queryText, values);
        return res.rows[0].count;
      })();
      return new QueryChain(promise, this);
    }
  };
}

module.exports = {
  createPgModel
};
