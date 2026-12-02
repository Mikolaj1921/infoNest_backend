// upd - global search service

const express = require('express');

// controllers
const searchController = require('../controllers/search.controller');

// ua: middleware
const { protect } = require('../middlewares/auth.middleware');
const validate = require('../middlewares/validate.middleware');

// validations
const { globalSearchSchema } = require('../validations/search.validation');

const router = express.Router();

// use protection
router.use(protect);

// ua: глобальний пошук по доступних сутностях системи
router.get('/', validate(globalSearchSchema), searchController.globalSearch);

module.exports = router;
