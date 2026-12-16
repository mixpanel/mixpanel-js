import { Promise } from '../utils/promise-polyfill';
import { window } from '../utils/window';

/**
 * @type {import('./wrapper').StorageWrapper}
 */
var IDBStorageWrapper = function (dbName, storeName, versionData, options) {
    this.dbName = dbName;
    this.storeName = storeName;
    this.version = versionData.version;
    this.storeNamesInDb = versionData.storeNames;
    // false to only open a database the device already has, for cleanup that mustn't create one
    this.createIfMissing = !options || options.createIfMissing !== false;
    /**
     * @type {Promise<IDBDatabase>|null}
     */
    this.dbPromise = null;
};

IDBStorageWrapper.prototype._openDb = function () {
    var dbName = this.dbName;
    var version = this.version;
    var storeNamesInDb = this.storeNamesInDb;
    var createIfMissing = this.createIfMissing;
    var open = function () {
        return new Promise(function (resolve, reject) {
            var openRequest = window.indexedDB.open(dbName, version);
            openRequest['onerror'] = function () {
                reject(openRequest.error);
            };

            openRequest['onsuccess'] = function () {
                resolve(openRequest.result);
            };

            openRequest['onupgradeneeded'] = function (ev) {
                if (!createIfMissing && ev['oldVersion'] === 0) {
                    // aborting fails the open; the new database stays at version 0, which
                    // databases() doesn't list
                    openRequest['transaction']['abort']();
                    return;
                }
                try {
                    var db = openRequest.result || (ev.target && ev.target.result);
                    if (!db) {
                        throw new Error('IndexedDB database unavailable during upgrade');
                    }

                    storeNamesInDb.forEach(function (storeName) {
                        if (!db.objectStoreNames.contains(storeName)) {
                            db.createObjectStore(storeName);
                        }
                    });
                } catch (err) {
                    reject(err);
                    try {
                        openRequest['transaction']['abort']();
                    } catch (abortErr) {
                        return;
                    }
                }
            };
        });
    };

    // where the browser lists its databases, a missing one isn't even opened
    if (createIfMissing || !window.indexedDB['databases']) {
        return open();
    }
    return window.indexedDB['databases']().then(function (databases) {
        for (var i = 0; i < databases.length; i++) {
            if (databases[i]['name'] === dbName) {
                return open();
            }
        }
        return Promise.reject(dbName + ' does not exist');
    });
};

IDBStorageWrapper.prototype.init = function () {
    if (!window.indexedDB) {
        return Promise.reject('indexedDB is not supported in this browser');
    }

    if (!this.dbPromise) {
        this.dbPromise = this._openDb();
    }

    return this.dbPromise
        .then(function (dbOrError) {
            if (dbOrError instanceof window['IDBDatabase']) {
                return Promise.resolve();
            } else {
                return Promise.reject(dbOrError);
            }
        });
};

IDBStorageWrapper.prototype.isInitialized = function () {
    return !!this.dbPromise;
};

/**
 * @param {IDBTransactionMode} mode
 * @param {function(IDBObjectStore): void} storeCb
 */
IDBStorageWrapper.prototype.makeTransaction = function (mode, storeCb) {
    var storeName = this.storeName;
    var doTransaction = function (db) {
        return new Promise(function (resolve, reject) {
            var transaction = db.transaction(storeName, mode);
            transaction.oncomplete = function () {
                resolve(transaction);
            };
            transaction.onabort = transaction.onerror = function () {
                reject(transaction.error);
            };

            storeCb(transaction.objectStore(storeName));
        });
    };

    return this.dbPromise
        .then(doTransaction)
        .catch(function (err) {
            if (err && err['name'] === 'InvalidStateError') {
                // try reopening the DB if the connection is closed
                this.dbPromise = this._openDb();
                return this.dbPromise.then(doTransaction);
            } else {
                return Promise.reject(err);
            }
        }.bind(this));
};

IDBStorageWrapper.prototype.setItem = function (key, value) {
    return this.makeTransaction('readwrite', function (objectStore) {
        objectStore.put(value, key);
    });
};

IDBStorageWrapper.prototype.getItem = function (key) {
    var req;
    return this.makeTransaction('readonly', function (objectStore) {
        req = objectStore.get(key);
    }).then(function () {
        return req.result;
    });
};

IDBStorageWrapper.prototype.removeItem = function (key) {
    return this.makeTransaction('readwrite', function (objectStore) {
        objectStore.delete(key);
    });
};

IDBStorageWrapper.prototype.getAll = function () {
    var req;
    return this.makeTransaction('readonly', function (objectStore) {
        req = objectStore.getAll();
    }).then(function () {
        return req.result;
    });
};

export {
    IDBStorageWrapper
};
