import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// ОЧИСТКА ПЕРЕД ЗАПУСКОМ
console.log('🧹 React: Очищаю localStorage...')

//0. Удаляем все старые токены
const keysToRemove = []
for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key.includes('auth') || key.includes('token') || key.includes('chat')) {
        keysToRemove.push(key)
    }
}
keysToRemove.forEach(key => {
    console.log(`🗑️ Удаляю: ${key}`)
    localStorage.removeItem(key)
})

// Устанавливаем новый токен из .env
const freshToken = import.meta.env.VITE_TOKEN_CHAT_BACK
if (freshToken) {
    console.log('✅ React: Устанавливаю свежий токен')
    localStorage.setItem('react_auth_token', freshToken)
} else {
    console.warn('⚠️ React: VITE_TOKEN_CHAT_BACK не найден')
}

console.log('✅ React: Очистка завершена')
// ==================== КОНЕЦ ОЧИСТКИ ====================

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
