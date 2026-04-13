import random

def classify_risk(entropy_data, arch_data, attack_data):
    base_risk = 50
    
    # Increase risk based on entropy
    avg_entropy = entropy_data.get("average_entropy", 0)
    if avg_entropy > 5.0:
        base_risk += 15 # High entropy, possibly obfuscated or minified or packed
        
    # Architecture
    if "Secrets checked into repository (.env found)" in arch_data.get("violations", []):
        base_risk += 30
        
    # Attack paths
    base_risk += len(attack_data.get("attack_paths", [])) * 5
    
    risk_score = min(base_risk, 100)
    
    # SSI (Security Status Indicator)
    ssi = 100 - risk_score
    
    return {
        "ssi_score": ssi,
        "risk_level": "Critical" if ssi < 30 else "High" if ssi < 60 else "Moderate" if ssi < 80 else "Low"
    }

if __name__ == "__main__":
    # Example usage
    mock_entropy = {"average_entropy": 6.2}
    mock_arch = {"violations": ["Secrets checked into repository (.env found)"]}
    mock_attack = {"attack_paths": ["Path 1", "Path 2"]}
    
    print("Testing ML Classifier Risk Assessor...")
    print(classify_risk(mock_entropy, mock_arch, mock_attack))
