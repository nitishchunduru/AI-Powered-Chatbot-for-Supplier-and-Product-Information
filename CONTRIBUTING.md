# Contributing

Thanks for helping out! Bug reports, new question types, better sample data and documentation fixes are all welcome.

## Getting set up

Follow the Quick start in the [README](README.md) to run the backend and frontend.

## Making a change

1. Fork the repository and create a branch, for example `fix/price-parsing`.
2. Make your change.
3. Add or update tests:
   - New question types or parser changes: `backend/tests/test_chat.py`
   - Claude mode: `backend/tests/test_ai.py` (uses a fake client; never call the real API in tests)
   - API changes: `backend/tests/test_api.py`
   - UI changes: `frontend/src/Chatbox.test.jsx`
4. Run all tests: `cd backend && pytest`, then `cd frontend && npm test`.
5. Open a pull request that explains what changed and why.

## Good first contributions

Look for issues labelled **good first issue**. Examples of welcome changes:

- Support a new question pattern, such as "products between 10 and 50 dollars"
- Add CSV import for suppliers and products
- Teach the rules engine a new phrasing that Claude mode already understands
- Improve the help message or error text

## Guidelines

- Keep sample data fictional. Never commit real supplier contacts or confidential procurement data.
- Keep the backend free of required external services so it runs out of the box.
- Be kind and constructive in reviews and discussions.
