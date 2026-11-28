# Building the original Dithermark app

This guide covers the original Dithermark entry points. See the [Stipple README](../README.md) to build the browser darkroom.

## Dependencies for building

* Node.js >= 22

## Initial setup

* Clone or download this repository
* Open a command line and `cd` into the project directory
* Run `cp unsplash-secrets.example.js unsplash-secrets.js` to copy `unsplash-secrets.example.js` to `unsplash-secrets.js`
* Run `npm install`

## Running locally

* Run `npm run start:upstream`
* Open your browser to [localhost:3000](http://localhost:3000)
* If the page looks broken, you might have loaded the page before webpack compilation has completed. Check your console output to see if the webpack compilation completed message is there, and try reloading the page.

## Creating a static development build

* Run `npm run build:upstream`
* A static version of the site is in the `deploy` directory

## Creating a static production build

* Run `npm run deploy:upstream`
* A static version of the site is in the `deploy` directory
