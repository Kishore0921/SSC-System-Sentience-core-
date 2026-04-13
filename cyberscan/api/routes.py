from flask import Blueprint, request, jsonify
from analysis.github_parser import fetch_repo_files
from analysis.entropy import analyze_entropy
from analysis.architecture import detect_patterns
from analysis.attack_simulation import simulate_attacks
from ml.classifier import classify_risk

api_blueprint = Blueprint('api', __name__)

@api_blueprint.route('/analyze', methods=['POST'])
def analyze():
    data = request.json
    repo_url = data.get('repo_url')
    
    if not repo_url:
        return jsonify({"error": "repo_url is required"}), 400
        
    print(f"Analyzing {repo_url}...")
    
    files = fetch_repo_files(repo_url)
    
    entropy_results = analyze_entropy(files)
    architecture_results = detect_patterns(files)
    attack_results = simulate_attacks(architecture_results, files)
    risk_results = classify_risk(entropy_results, architecture_results, attack_results)
    
    return jsonify({
        "status": "success",
        "repo": repo_url,
        "files_analyzed": list(files.keys()),
        "entropy": entropy_results,
        "architecture": architecture_results,
        "attack_simulation": attack_results,
        "risk": risk_results
    })
