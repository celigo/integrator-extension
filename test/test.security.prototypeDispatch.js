'use strict'

// Regression tests for PRE-30751: /function dispatch must not resolve inherited
// Object.prototype members as connectors, objects or functions, and must never
// leave the global Object.prototype mutated.

var testUtil = require('./util')
var util = require('../lib/util')
var should = require('should')

var validConnectorId = '9ce44f88a25272b6d9cbb430ebbcfcf1'
var bearerToken = 'ott873f2beed978433997c42b4e5af05d9b'

function snapshotObjectProto () {
  return Object.getOwnPropertyNames(Object.prototype).sort().join(',')
}

describe('Security - inherited Object.prototype dispatch (PRE-30751)', function () {
  var protoBefore

  before(function (done) {
    protoBefore = snapshotObjectProto()
    testUtil.createMockExtension(false, true, false, done)
  })

  afterEach(function () {
    // The global Object.prototype must be untouched after every crafted call.
    snapshotObjectProto().should.equal(protoBefore)
    should.not.exist(Object.getOwnPropertyDescriptor(Object.prototype, 'diy'))
  })

  it('rejects an inherited _connectorId (__proto__) instead of resolving Object.prototype', function (done) {
    var extensionProperties = { _connectorId: '__proto__', function: '__defineGetter__' }
    var options = 'diy'

    testUtil.callFunction(options, extensionProperties, function (four0xErrors, data) {
      var expected = [{
        code: 'invalid_field',
        message: 'The _connectorId set in the extension options does\'t match any of the _connectorId\'s present in extension configuration.'
      }]
      testUtil.validateErrorsRetured(four0xErrors, expected)
      done()
    })
  })

  it('rejects an inherited _connectorId (constructor)', function (done) {
    var extensionProperties = { _connectorId: 'constructor', function: 'call' }
    var options = {}

    testUtil.callFunction(options, extensionProperties, function (four0xErrors, data) {
      four0xErrors.statusCode.should.equal(422)
      four0xErrors.errors[0].code.should.equal('invalid_field')
      done()
    })
  })

  var inheritedFunctions = ['__defineGetter__', '__defineSetter__', 'constructor', 'hasOwnProperty', 'toString', 'valueOf', 'isPrototypeOf']
  inheritedFunctions.forEach(function (fnName) {
    it('rejects inherited function name "' + fnName + '" on a valid connector', function (done) {
      var extensionProperties = { _connectorId: validConnectorId, type: 'hook', function: fnName }
      var options = { key: 'v', bearerToken: bearerToken }

      testUtil.callFunction(options, extensionProperties, function (four0xErrors, data) {
        var expected = [{
          message: 'The function passed in the extension options doesn\'t map to a function.',
          code: 'invalid_function'
        }]
        testUtil.validateErrorsRetured(four0xErrors, expected)
        done()
      })
    })
  })

  it('rejects an inherited type (__proto__) with object_not_found', function (done) {
    var extensionProperties = { _connectorId: validConnectorId, type: '__proto__', function: 'doSomething' }
    var options = { key: 'v', bearerToken: bearerToken }

    testUtil.callFunction(options, extensionProperties, function (four0xErrors, data) {
      four0xErrors.statusCode.should.equal(422)
      four0xErrors.errors[0].code.should.equal('object_not_found')
      done()
    })
  })

  it('still dispatches a legitimate connector function', function (done) {
    var extensionProperties = { _connectorId: validConnectorId, type: 'hook', function: 'doSomething' }
    var options = { key: 'v', bearerToken: bearerToken }

    testUtil.callFunction(options, extensionProperties, function (four0xErrors, data) {
      should.not.exist(four0xErrors)
      data[0].function.should.equal('doSomething')
      done()
    })
  })
})

describe('Security - util helpers (PRE-30751)', function () {
  it('getObjectName returns undefined for unknown/inherited types', function () {
    should.equal(util.getObjectName('__proto__'), undefined)
    should.equal(util.getObjectName('constructor'), undefined)
    should.equal(util.getObjectName('bogus'), undefined)
    util.getObjectName('hook').should.equal('hooks')
    util.getObjectName('installer').should.equal('installer')
  })

  it('isReservedPrototypeName flags Object.prototype members only', function () {
    util.isReservedPrototypeName('__defineGetter__').should.equal(true)
    util.isReservedPrototypeName('constructor').should.equal(true)
    util.isReservedPrototypeName('hasOwnProperty').should.equal(true)
    util.isReservedPrototypeName('doSomething').should.equal(false)
  })

  it('hasOwn ignores inherited keys', function () {
    util.hasOwn({}, '__proto__').should.equal(false)
    util.hasOwn({}, 'hasOwnProperty').should.equal(false)
    util.hasOwn({ a: 1 }, 'a').should.equal(true)
  })
})
