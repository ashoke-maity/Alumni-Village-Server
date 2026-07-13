// Mock mongoose to return UUIDs instead of MongoDB ObjectIds for Postgres compatibility
const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id) {
  if (id === 'mongoose') {
    const crypto = require('crypto');
    function MockObjectId(str) {
      if (!(this instanceof MockObjectId)) {
        return str || crypto.randomUUID();
      }
      this.str = str || crypto.randomUUID();
    }
    MockObjectId.prototype.toString = function() {
      return this.str;
    };
    MockObjectId.prototype.valueOf = function() {
      return this.str;
    };

    return {
      Types: {
        ObjectId: MockObjectId
      },
      Schema: class Schema {
        constructor() {
          this.pre = () => {};
        }
      },
      model: function(name, schema) {
        return {};
      }
    };
  }
  return originalRequire.apply(this, arguments);
};

const dotenv = require('dotenv').config();
const express = require('express');
const http = require('http'); // new
const app = express();
const { dbConnect } = require('./config/db');
const userRouters = require('./routes/userRoutes');
const adminRoutes = require('./routes/adminRoutes');
const fetchRouter = require('./routes/fetchRoutes');
const adminjobRouter = require('./routes/AdminJobRoutes');
const AdminEventRouter = require('./routes/AdminEventRoutes');
const AdminStoryRouter = require('./routes/AdminStoryRoutes');
const AdminImageUploadRouter = require('./routes/cloudinaryRoutes');
const UserImageUploadRouter = require('./routes/cloudinaryRoutes');
const fetchAdminJobsRouter = require('./routes/FetchAdminJobRoutes');
const fetchAdminEventRouter = require('./routes/FetchAdminEventRoutes');
const fetchAdminStoryRouter = require('./routes/FetchAdminStoryRoutes');
const UserPostRouter = require('./routes/UserPostRoutes');
const UserInteractionWithAdminRouter = require('./routes/UserInteractionWithAdminRoutes');
const NotificationRouter = require('./routes/notificationRoutes');
const UserSearchRouter = require('./routes/UserSearchRoutes');
const AnnouncementRouter = require('./routes/AdminAnnouncementRoutes');
const FetchAnnouncementByUserRouter = require('./routes/FetchAnnouncementByUserRoutes');
const StatRouter = require('./routes/AdminStatRoutes');
const AdminManagementRouter = require('./routes/AdminManagementRoutes');
const AdminInvitationRouter = require('./routes/AdminInvitationRoutes');
const AdminFetchUserPostRouter = require('./routes/AdminFetchUserPostRouter');
const PhoneEmailRouter = require('./routes/PhoneEmailRoutes');
const UserInvitationRoutes = require('./routes/UserInvitationRoutes');
const DeveloperAnnouncementRouter = require('./routes/DeveloperAnnouncementRoutes');
const DeveloperStatRouter = require('./routes/DeveloperStatRoutes');
const DeveloperJobRouter = require('./routes/DeveloperJobRoutes');
const DeveloperEventRouter = require('./routes/DeveloperEventRoutes');
const DeveloperStoryRouter = require('./routes/DeveloperStoryRoutes');
const DeveloperManagementRouter = require('./routes/DeveloperManagementRoutes');
const { initializeSocket } = require('./middlewares/Socket');
const server = http.createServer(app);

// cors
const cors = require('cors');
const corsOptions = require('./middlewares/Cors');

// db connection
const myDb = dbConnect();

// default middlewares
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(cors(corsOptions));

// server checking connection
app.get('/', (req, res) => {
    res.status(200).json({ message: 'Server is running' });
});

// routes
const developerRoutes = require('./routes/developerRoutes');
app.use(process.env.DEVELOPER_ROUTE, developerRoutes); // developer URL
app.use(process.env.DEVELOPER_ROUTE, DeveloperAnnouncementRouter);
app.use(process.env.DEVELOPER_ROUTE, DeveloperStatRouter);
app.use(process.env.DEVELOPER_ROUTE, DeveloperJobRouter);
app.use(process.env.DEVELOPER_ROUTE, DeveloperEventRouter);
app.use(process.env.DEVELOPER_ROUTE, DeveloperStoryRouter);
app.use(process.env.DEVELOPER_ROUTE, DeveloperManagementRouter);
app.use(process.env.ADMIN_ROUTE, adminRoutes); // admin URL
app.use(process.env.USER_ROUTE, userRouters); //user URL
app.use(process.env.ADMIN_ROUTE, adminjobRouter); // admin job URL
app.use(process.env.ADMIN_ROUTE, AdminEventRouter); // admin event route
app.use(process.env.ADMIN_ROUTE, AdminStoryRouter) // admin success story post
app.use(process.env.USER_ROUTE, UserPostRouter) // user can post anything
app.use(process.env.USER_ROUTE, UserInteractionWithAdminRouter); // user interaction with admin posts
app.use(process.env.ADMIN_ROUTE, AnnouncementRouter); // admin can see announcements
app.use(process.env.ADMIN_ROUTE, StatRouter); // admin can see stats
app.use(process.env.ADMIN_ROUTE, AdminManagementRouter); // admin management routes
app.use(process.env.ADMIN_ROUTE, AdminInvitationRouter); // admin invitation routes
app.use(process.env.ADMIN_ROUTE, UserInvitationRoutes); // admin create user invitation
app.use(process.env.USER_ROUTE, UserInvitationRoutes); // user accept invitation

// fetching route
app.use(process.env.ADMIN_ROUTE, fetchRouter); // admin can access user data
app.use(process.env.USER_ROUTE, fetchAdminJobsRouter); // user can fetch jobs posted by admin
app.use(process.env.USER_ROUTE, fetchAdminEventRouter); // user can fetch events posted by admin
app.use(process.env.USER_ROUTE, fetchAdminStoryRouter); // user can fetch success stories posted by admin
app.use(process.env.USER_ROUTE, NotificationRouter); // user can get the notification
app.use(process.env.USER_ROUTE, UserSearchRouter); // user search route
app.use(process.env.USER_ROUTE, FetchAnnouncementByUserRouter); // user can see announcements
app.use(process.env.ADMIN_ROUTE, AdminFetchUserPostRouter); // admin can fetch user posts
app.use(process.env.USER_ROUTE, PhoneEmailRouter); // user phone/email JSON fetch

// image upload route
app.use(process.env.ADMIN_ROUTE, AdminImageUploadRouter); // admin image upload
app.use(process.env.USER_ROUTE, UserImageUploadRouter); // user image upload

// web socket
const io = initializeSocket(server);
app.set("io", io);

// start server
server.listen(process.env.PORT, () => {
    console.log(`This server is running on ${process.env.PORT}`)
});