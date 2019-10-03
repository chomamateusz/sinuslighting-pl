const { getConfigOrFail } = require('@bit/amazingdesign.utils.config')

const API_DOWNLOADER_URL = getConfigOrFail('API_DOWNLOADER_URL')

module.exports = (id, bucketName = 'photos') => (
  API_DOWNLOADER_URL + '/' + bucketName + '/' + id
)
