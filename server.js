// Nodemon trigger comment for schema update
// Polyfill removed SlowBuffer in Node.js 25+ for legacy dependencies (e.g. buffer-equal-constant-time via jsonwebtoken)
const buffer = require('buffer');
if (!buffer.SlowBuffer) {
    buffer.SlowBuffer = function SlowBuffer(size) {
        return buffer.Buffer.allocUnsafeSlow(size);
    };
    buffer.SlowBuffer.prototype = buffer.Buffer.prototype;
}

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
const ControlRoomRouter = require('./routes/ControlRoomRoutes');
const { adminBatchRouter, developerBatchRouter, userMessageRouter } = require('./routes/BatchMessageRoutes');
const { adminModerationRouter, developerModerationRouter, userStatusRouter } = require('./routes/ModerationRoutes');
const directMessageRouter = require('./routes/DirectMessageRoutes');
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
app.use('/alumniConnect/developer-portal', developerRoutes); // developer URL
app.use('/alumniConnect', ControlRoomRouter.publicControlRouter); // public read-only controls snapshot
app.use('/alumniConnect/developer-portal', DeveloperAnnouncementRouter);
app.use('/alumniConnect/developer-portal', DeveloperStatRouter);
app.use('/alumniConnect/developer-portal', DeveloperJobRouter);
app.use('/alumniConnect/developer-portal', DeveloperEventRouter);
app.use('/alumniConnect/developer-portal', DeveloperStoryRouter);
app.use('/alumniConnect/developer-portal', DeveloperManagementRouter);
app.use('/alumniConnect/developer-portal', ControlRoomRouter);
app.use('/alumniConnect/developer-portal', developerBatchRouter);
app.use('/alumniConnect/developer-portal', developerModerationRouter);
app.use('/alumniConnect/admin-portal', adminRoutes); // admin URL
app.use('/alumniConnect/admin-portal', adminModerationRouter);
// Mount userMessageRouter, directMessageRouter & userStatusRouter before userRouters so specific /user/* routes aren't shadowed by /user/:userId
app.use('/alumniConnect', userStatusRouter);
app.use('/alumniConnect', directMessageRouter);
app.use('/alumniConnect', userMessageRouter); // user received messages
app.use('/alumniConnect', userRouters); //user URL
app.use('/alumniConnect/admin-portal', adminBatchRouter); // admin batch classification & messaging
app.use('/alumniConnect/admin-portal', adminjobRouter); // admin job URL
app.use('/alumniConnect/admin-portal', AdminEventRouter); // admin event route
app.use('/alumniConnect/admin-portal', AdminStoryRouter) // admin success story post
app.use('/alumniConnect', UserPostRouter) // user can post anything
app.use('/alumniConnect', UserInteractionWithAdminRouter); // user interaction with admin posts
app.use('/alumniConnect/admin-portal', AnnouncementRouter); // admin can see announcements
app.use('/alumniConnect/admin-portal', StatRouter); // admin can see stats
app.use('/alumniConnect/admin-portal', AdminManagementRouter); // admin management routes
app.use('/alumniConnect/admin-portal', AdminInvitationRouter); // admin invitation routes
app.use('/alumniConnect/admin-portal', UserInvitationRoutes); // admin create user invitation
app.use('/alumniConnect', UserInvitationRoutes); // user accept invitation

// fetching route
app.use('/alumniConnect/admin-portal', fetchRouter); // admin can access user data
app.use('/alumniConnect', fetchAdminJobsRouter); // user can fetch jobs posted by admin
app.use('/alumniConnect', fetchAdminEventRouter); // user can fetch events posted by admin
app.use('/alumniConnect', fetchAdminStoryRouter); // user can fetch success stories posted by admin
app.use('/alumniConnect', NotificationRouter); // user can get the notification
app.use('/alumniConnect', UserSearchRouter); // user search route
app.use('/alumniConnect', FetchAnnouncementByUserRouter); // user can see announcements
app.use('/alumniConnect/admin-portal', AdminFetchUserPostRouter); // admin can fetch user posts
app.use('/alumniConnect', PhoneEmailRouter); // user phone/email JSON fetch

// image upload route
app.use('/alumniConnect/admin-portal', AdminImageUploadRouter); // admin image upload
app.use('/alumniConnect', UserImageUploadRouter); // user image upload

// web socket
const io = initializeSocket(server);
app.set("io", io);

// start server
server.listen(process.env.PORT, () => {
    console.log(`This server is running on ${process.env.PORT}`)
});