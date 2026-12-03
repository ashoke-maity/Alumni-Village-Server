const { getControls } = require('../controllers/ControlRoomController');

const PORTAL_META = {
  admin: {
    key: 'admin_portal_enabled',
    msg: 'The Admin Portal is temporarily disabled by the Super Admin.',
  },
  user: {
    key: 'user_portal_enabled',
    msg: 'The User Portal is temporarily disabled by the Super Admin.',
  },
};

/**
 * Checks whether a portal (and emergency lockdown) permits access right now.
 */
async function checkPortalAccess(portal) {
  const controls = await getControls();
  if (controls.server_lockdown) {
    return {
      allowed: false,
      statusCode: 503,
      code: 'SERVER_LOCKDOWN',
      controlKey: 'server_lockdown',
      msg: 'System is temporarily in emergency lockdown. Please try again later.',
    };
  }
  const meta = PORTAL_META[portal];
  if (meta && !controls[meta.key]) {
    return {
      allowed: false,
      statusCode: 503,
      code: 'PORTAL_DISABLED',
      controlKey: meta.key,
      msg: meta.msg,
    };
  }
  return { allowed: true, controls };
}

/**
 * Express middleware enforcing portal access (used on public & protected routes).
 */
function requirePortalAccess(portal) {
  return async (req, res, next) => {
    try {
      const check = await checkPortalAccess(portal);
      if (!check.allowed) {
        return res.status(check.statusCode).json({
          status: 0,
          success: false,
          code: check.code,
          controlKey: check.controlKey,
          msg: check.msg,
          message: check.msg,
        });
      }
      next();
    } catch (err) {
      console.error('System control check error:', err);
      next();
    }
  };
}

/**
 * Express middleware enforcing a specific feature control toggle.
 */
function requireControl(controlKey, disabledMessage) {
  return async (req, res, next) => {
    try {
      const portal = controlKey.startsWith('admin_') ? 'admin' : 'user';
      const portalCheck = await checkPortalAccess(portal);
      if (!portalCheck.allowed) {
        return res.status(portalCheck.statusCode).json({
          status: 0,
          success: false,
          code: portalCheck.code,
          controlKey: portalCheck.controlKey,
          msg: portalCheck.msg,
          message: portalCheck.msg,
        });
      }

      if (!portalCheck.controls[controlKey]) {
        const msg =
          disabledMessage ||
          'This feature has been temporarily disabled by the Super Admin.';
        return res.status(403).json({
          status: 0,
          success: false,
          code: 'CONTROL_DISABLED',
          controlKey,
          msg,
          message: msg,
        });
      }

      next();
    } catch (err) {
      console.error('Feature control check error:', err);
      next();
    }
  };
}

module.exports = {
  checkPortalAccess,
  requirePortalAccess,
  requireControl,
};
