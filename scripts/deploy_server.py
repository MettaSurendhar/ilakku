"""Deploys the import server to a Hugging Face Space.

Needs in .env.local: HF_TOKEN (a write token), GROQ_API_KEYS, DATABASE_URL (Neon),
SERVER_TOKEN (any long random text; the app sends it). Optional: HF_SPACE (default
<your user>/ilakku-server).

    pip install huggingface_hub
    python scripts/deploy_server.py
"""
import os, pathlib, sys, tempfile, shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent

def env():
    values = {}
    for line in (ROOT / '.env.local').read_text(encoding='utf8').splitlines():
        if '=' in line and not line.lstrip().startswith('#'):
            k, v = line.split('=', 1)
            values[k.strip()] = v.strip()
    return values

def main():
    from huggingface_hub import HfApi
    e = env()
    missing = [k for k in ('HF_TOKEN', 'GROQ_API_KEYS', 'DATABASE_URL', 'SERVER_TOKEN') if not e.get(k)]
    if missing:
        sys.exit('Missing in .env.local: ' + ', '.join(missing))
    api = HfApi(token=e['HF_TOKEN'])
    user = api.whoami()['name']
    space = e.get('HF_SPACE') or f'{user}/ilakku-server'
    api.create_repo(space, repo_type='space', space_sdk='docker', private=False, exist_ok=True)
    for k in ('GROQ_API_KEYS', 'DATABASE_URL', 'SERVER_TOKEN'):
        api.add_space_secret(space, k, e[k])
    for k in ('GROQ_MODEL', 'GROQ_FAST_MODEL', 'GROQ_VISION_MODEL', 'GROQ_VOICE_MODEL', 'GROQ_VISION_TOKENS'):
        if e.get(k):
            api.add_space_variable(space, k, e[k])
    # The Space gets the server folder, plus the card Hugging Face reads its settings from.
    with tempfile.TemporaryDirectory() as tmp:
        out = pathlib.Path(tmp)
        for name in ('Dockerfile', '.dockerignore', 'index.js', 'package.json', 'package-lock.json'):
            shutil.copy(ROOT / 'server' / name, out / name)
        shutil.copytree(ROOT / 'server' / 'lib', out / 'lib')
        (out / 'README.md').write_text(
            '---\ntitle: Ilakku server\nemoji: 📚\ncolorFrom: pink\ncolorTo: red\nsdk: docker\napp_port: 7860\npinned: false\n---\n\n'
            'Import and AI server for the Ilakku exam-preparation app. Requests need the access token.\n',
            encoding='utf8',
        )
        api.upload_folder(folder_path=str(out), repo_id=space, repo_type='space', commit_message='Deploy the Ilakku server')
    host = space.replace('/', '-').replace('_', '-').lower()
    print(f'Deployed. Server address: https://{host}.hf.space')
    print('It builds for a few minutes; watch it at https://huggingface.co/spaces/' + space)

if __name__ == '__main__':
    main()
