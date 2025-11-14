# Testing the Registry Manager

## Manual Testing

1. Start the development server:
   ```bash
   npm run dev
   ```

2. Open the test page in your browser:
   ```
   http://localhost:3000/test-registry.html
   ```

3. Test the following functionality:
   - **Fetch Registry**: Fetches the registry from the server (uses `/registry.json`)
   - **List Models**: Lists all available models (loads from cache or fetches if needed)
   - **Get Model Info**: Gets information about a specific model by name
   - **Load Cached Registry**: Loads the registry from IndexedDB cache
   - **Update Registry**: Refreshes the registry from the server

## Expected Behavior

### First Time (No Cache)
1. Click "Fetch Registry" - should fetch from server and cache in IndexedDB
2. Click "List Models" - should return the 3 sample models
3. Click "Get Model Info" - enter "llama-2-7b-chat-q4" - should return model details

### With Cache
1. Refresh the page
2. Click "List Models" - should load from IndexedDB cache (faster)
3. Click "Load Cached Registry" - should show cached data
4. Click "Update Registry" - should refresh from server

### Error Handling
1. Stop the dev server
2. Click "Fetch Registry" - should fall back to cached registry if available
3. Clear browser data (IndexedDB)
4. Click "Fetch Registry" with server stopped - should show network error

## Sample Registry

The test uses a sample registry with 3 models:
- llama-2-7b-chat-q4 (3.8GB)
- tinyllama-1.1b-q4 (637MB)
- phi-2-q5 (1.9GB)

Located at: `public/registry.json`
