from flask import Flask
from flask_cors import CORS
from dotenv import load_dotenv
import os

from api.routes import api_blueprint

load_dotenv()

app = Flask(__name__)
CORS(app)

app.register_blueprint(api_blueprint, url_prefix='/api')

@app.route('/')
def index():
    return "Cyberpunk Analyzer API is running.", 200

if __name__ == '__main__':
    port = int(os.environ.get("PORT", 5001))
    app.run(host='0.0.0.0', port=port, debug=True)
