import {createRoot} from 'react-dom/client'
import {useState} from 'react'
function App(){
const [am,set]=useState(false)
return <main lang={am?'am':'en'}><h1>NetVibeFactory</h1><button type="button" onClick={()=>set(!am)}>{am?'English':'አማርኛ'}</button><h2>{am?'ክምችት':'Stock'}</h2></main>}
const root=document.getElementById('root')
if(root) createRoot(root).render(<App/>)
