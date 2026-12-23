"""Deploys the import server to a Hugging Face Space.

Needs in .env.local: HF_TOKEN (a write token), GROQ_API_KEYS, DATABASE_URL (Neon),
SERVER_TOKEN and USAGE_KEY (both made for you when empty). Optional: HF_SPACE
(default <your user>/ilakku-server). USAGE_KEY opens the usage log in the app.
Hugging Face now needs PRO for Docker Spaces; render.yaml deploys to Render's free plan.

    pip install huggingface_hub
    python scripts/deploy_server.py
"""
import pathlib, re, secrets, shutil, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent

ENV = ROOT / '.env.local'

def env():
    values = {}
    for line in ENV.read_text(encoding='utf8').splitlines():
        if '=' in line and not line.lstrip().startswith('#'):
            k, v = line.split('=', 1)
            # A comment after the value starts at a # with a space before it.
            v = re.split(r'\s#', v, maxsplit=1)[0].strip().strip('"').strip("'")
            values[k.strip()] = v
    return values

def ensure_token(values, name):
    """Makes a random token when `name` is empty, and saves it in .env.local."""
    if values.get(name):
        return values
    token = secrets.token_hex(24)
    lines = ENV.read_text(encoding='utf8').splitlines()
    done = False
    for i, line in enumerate(lines):
        if re.match(rf'\s*{name}\s*=', line):
            lines[i] = f'{name}={token}'
            done = True
    if not done:
        lines.append(f'{name}={token}')
    ENV.write_text('\n'.join(lines) + '\n', encoding='utf8')
    print(f'Made {name} and saved it in .env.local')
    return {**values, name: token}

def main():
    from huggingface_hub import HfApi
    e = env()
    missing = [k for k in ('HF_TOKEN', 'GROQ_API_KEYS', 'DATABASE_URL') if not e.get(k)]
    if missing:
        sys.exit('Missing in .env.local: ' + ', '.join(missing))
    e = ensure_token(e, 'SERVER_TOKEN')
    e = ensure_token(e, 'USAGE_KEY')
    api = HfApi(token=e['HF_TOKEN'])
    user = api.whoami()['name']
    space = e.get('HF_SPACE') or f'{user}/ilakku-server'
    api.create_repo(space, repo_type='space', space_sdk='docker', private=False, exist_ok=True)
    for k in ('GROQ_API_KEYS', 'DATABASE_URL', 'SERVER_TOKEN', 'USAGE_KEY'):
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
