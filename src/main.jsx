import React from 'react'
import {createRoot} from 'react-dom/client'
import Orders from './Orders'
import './mobile.css'
import {telegram} from './telegram'
telegram()
createRoot(document.getElementById('root')).render(<Orders/>)
