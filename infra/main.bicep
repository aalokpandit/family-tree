@description('Primary Azure region for the Storage Account.')
param location string = resourceGroup().location

@description('Azure Static Web Apps region (must be one of the supported SWA regions).')
@allowed([
  'westus2'
  'centralus'
  'eastus2'
  'westeurope'
  'eastasia'
])
param swaLocation string = 'westus2'

@description('Name of the Azure Static Web App resource.')
param appName string = 'family-tree'

@description('Globally unique Storage Account name (3-24 lowercase letters and numbers).')
param storageAccountName string = 'stfamtree${uniqueString(resourceGroup().id)}'

@description('Private blob container name for family tree JSON files.')
param blobContainerName string = 'family-data'

@description('Blob object name for the family tree JSON file.')
param blobTreeName string = 'tree.json'

resource storageAccount 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageAccountName
  location: location
  sku: {
    name: 'Standard_LRS'
  }
  kind: 'StorageV2'
  properties: {
    accessTier: 'Hot'
    allowBlobPublicAccess: false
    allowSharedKeyAccess: true
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storageAccount
  name: 'default'
  properties: {
    isVersioningEnabled: true
  }
}

resource familyContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: blobContainerName
  properties: {
    publicAccess: 'None'
  }
}

resource staticWebApp 'Microsoft.Web/staticSites@2023-12-01' = {
  name: appName
  location: swaLocation
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  properties: {}
}

var storageKey = storageAccount.listKeys().keys[0].value
var blobConnectionString = 'DefaultEndpointsProtocol=https;AccountName=${storageAccount.name};AccountKey=${storageKey};EndpointSuffix=${environment().suffixes.storage}'

resource staticWebAppSettings 'Microsoft.Web/staticSites/config@2023-12-01' = {
  parent: staticWebApp
  name: 'appsettings'
  properties: {
    BLOB_CONNECTION_STRING: blobConnectionString
    BLOB_CONTAINER_NAME: familyContainer.name
    BLOB_TREE_NAME: blobTreeName
  }
}

output staticWebAppName string = staticWebApp.name
output staticWebAppUrl string = 'https://${staticWebApp.properties.defaultHostname}'
output storageAccountName string = storageAccount.name
output blobContainerName string = familyContainer.name
