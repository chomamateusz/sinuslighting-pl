const axios = require('axios')

const { getConfigOrFail } = require('@bit/amazingdesign.utils.config')

const API_ACTIONS_URL = getConfigOrFail('API_ACTIONS_URL')

const qs = require('qs')

module.exports = (collectionName, options) => {
  return axios.get(
    API_ACTIONS_URL + '/' + collectionName,
    {
      params: options && options.params,
      paramsSerializer: qs.stringify,
    }
  )
    .then(response => {
      const data = response.data && response.data.rows

      if (options && options.singleton) {
        return data && data[0]
      }

      return data
    })
    .catch(console.log)
}