import React from 'react'
import {createRoot} from 'react-dom/client'
import './style.css'
import {App} from './App.jsx'
import {start} from './projects/session.js'

createRoot(document.getElementById('root')).render(<App/>)
start()
