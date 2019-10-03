require('dotenv').config()

const express = require('express')
const exphbs = require('express-handlebars')
const bodyParser = require('body-parser')
const path = require('path')
const cors = require('cors')
const { getConfig } = require('@bit/amazingdesign.utils.config')
const draftToHtml = require('draftjs-to-html')

const sendMail = require('./emaillabs-sender')
const errorHandler = require('./errorHandler')
const getFileSrc = require('./getFileSrc')
const getDataFromCMS = require('./getDataFromCMS')

const app = express()

app.use(cors())
app.use(bodyParser.json())
app.use(bodyParser.urlencoded({ extended: true }))

app.engine('handlebars', exphbs({
  defaultLayout: 'main',
  helpers: {
    ifCond: (v1, v2, options) => {
      if (v1 === v2) {
        return options.fn(this);
      }
      return options.inverse(this);
    },
    breaklines: (text) => text && text.replace(/(\r\n|\n|\r)/gm, '<br />'),
    draftToHTML: (value) => draftToHtml(value),
    flexBasisFromArrayLength: (arr) => (100 / arr.length + '%'),
    imgSrc: (id) => getFileSrc(id, 'photos'),
    fileSrc: (id) => getFileSrc(id, 'files'),
    ifEven: (conditional, options) => conditional % 2 == 0
      ? options.fn(this)
      : options.inverse(this),
    ifNotEven: (conditional, options) => conditional % 2 !== 0
      ? options.fn(this)
      : options.inverse(this)
  },
  layoutsDir: path.join(__dirname, "../views/layouts"),
  partialsDir: path.join(__dirname, "../views/partials"),
}))
app.set('view engine', 'handlebars')

app.use('/', express.static(path.join(__dirname, '../public')))

const getCommonData = async () => ({
  settings: await getDataFromCMS('settings', { singleton: true }),
  footerphotos: await getDataFromCMS('footerphotos', { singleton: true }),
  menu: await getDataFromCMS('menu', { singleton: true }),
})

const renderMainPage = async (req, res) => {
  const data = {
    ...(await getCommonData()),
    gallery: await getDataFromCMS('gallery', { singleton: true }),
  }

  res.render('index', data)
}

const renderPage = async (req, res) => {
  const slug = req.params.slug
  const pagesData = await getDataFromCMS('pages', { limit: 1000000000, params: { query: { slug } } })

  const pageData = pagesData[0]

  if (!pageData) {
    res.status(404).render('404', await getCommonData())
    return
  }

  const data = {
    ...(await getCommonData()),
    pageData
  }

  res.render('page', data)
}

app.get('/', renderMainPage)
app.get('/pages/:slug', renderPage)

app.get('/thanks/newsletter', async (req, res) => res.render('thanks-newsletter', await getCommonData()))
app.get('/thanks/contact', async (req, res) => res.render('thanks-contact', await getCommonData()))


app.post('/mailer', sendMail)

app.use(async (req, res, next) => res.status(404).render('404', await getCommonData()))

app.use(errorHandler)

const port = getConfig('PORT') || 80

app.listen(
  port,
  () => console.log('APP STARTED on port ' + port)
)