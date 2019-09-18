const request = require('request')

const sendMail = (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", '*')

    let isValidOrError = validate(req)

    if (isValidOrError !== true) {
        res.json(isValidOrError)
        return
    }

    let emailArr = req.body.emails

    sendEmailThroughEmailLabs(
        emailArr,
        req.body.subject,
        req.body.message,
        req.body.from,
        req.body.fromName,
        function (error, response, body) {
            if (req.body.redirect)
                res.redirect(req.body.redirect)
            else
                res.json([
                    {
                        error,
                        response,
                        body
                    }
                ])
        })
}

const validate = (req) => {
    if (
        req.get('host').indexOf('sinuslighting.pl') === -1
        &&
        req.get('host').indexOf('sinuslighting.amazingdesign.eu') === -1
    ) {
        return { error: 'Unauthorized domain!' }
    }
    if (!(req.body.emails && Array.isArray(req.body.emails))) {
        return { error: 'I expect an array of emails in emails property!' }
    }
    if (!req.body.subject) {
        return { error: 'I expect an subject in subject property!' }
    }
    if (!req.body.message) {
        return { error: 'I expect an message in message property!' }
    }
    if (!req.body.from) {
        return { error: 'I expect an from in from property!' }
    }
    if (!req.body.fromName) {
        return { error: 'I expect an from name in fromName property!' }
    }

    return true
}

const sendEmailThroughEmailLabs = (emailsArr, subject, message, from, from_name, callback) => {
    const smtp = ''

    const appkey = ''
    const secret = ''

    let toObject = {}
    emailsArr.forEach((element) => {
        toObject[element] = [{ element: parseInt(Math.random() * 10000, 10) + element.slice(element.indexOf('@')) }]
    })

    const options = {
        method: 'POST',
        url: 'https://api.emaillabs.net.pl/api/new_sendmail',
        form: {
            smtp_account: smtp,
            to: toObject,
            subject,
            html: message,
            txt: message,
            from,
            from_name
        },
        headers: {
            'Authorization': 'Basic ' + new Buffer(appkey + ":" + secret).toString("base64")
        }
    }

    request(options, callback)
}

module.exports = sendMail