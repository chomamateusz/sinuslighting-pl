require('dotenv').config()

const express = require('express')
const exphbs = require('express-handlebars')
const bodyParser = require('body-parser')
const path = require('path')
const fetch = require('node-fetch')
const cors = require('cors')
const { getConfig } = require('@bit/amazingdesign.utils.config')

const sendMail = require('./emaillabs-sender')
const errorHandler = require('./errorHandler')

const app = express()

app.use(cors())
app.use(bodyParser.json())
app.use(bodyParser.urlencoded({ extended: true }))

app.engine('handlebars', exphbs({
  defaultLayout: 'main',
  helpers: {
    ifEven: (conditional, options) => conditional % 2 == 0
      ? options.fn(this)
      : options.inverse(this),
    ifNotEven: (conditional, options) => conditional % 2 !== 0
      ? options.fn(this)
      : options.inverse(this)
  }
}))

app.set('view engine', 'handlebars')

app.use('/', express.static(path.join(__dirname, '../public')))

const renderPage = pageName => (req, res) => {
  const data = {}

  res.render(pageName, data)
}

const renderPages = async (req, res) => {
  const slug = req.params.slug
  // const data = await getDataFromCMS('pages')

  // const pageData = data.find(row => row.slug === slug)

  // if (!pageData) {
  //   res.status(404).render('404')
  //   return
  // }

  // res.render('page', pageData)
  res.render('page', {})
}

app.get('/', renderPage('index'))
app.get('/pages/:slug', renderPages)
app.post('/mailer', sendMail)

app.get('*', renderPage('404'))

app.use(errorHandler)

const port = getConfig('PORT') || 80

app.listen(
  port,
  () => console.log('APP STARTED on port ' + port)
)