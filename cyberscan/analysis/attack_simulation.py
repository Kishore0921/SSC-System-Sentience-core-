import random

def simulate_attacks(architecture_data, file_data):
    # create attack paths based on the repo structure
    paths = []
    
    # generate some dummy nodes for d3 graph
    nodes = [{"id": "Start (Attacker)"}]
    links = []
    
    if "REST API" in architecture_data.get("detected_patterns", []):
        nodes.append({"id": "API Endpoint"})
        nodes.append({"id": "Database"})
        links.append({"source": "Start (Attacker)", "target": "API Endpoint", "type": "SQL Injection"})
        links.append({"source": "API Endpoint", "target": "Database", "type": "Data Exfiltration"})
        paths.append("API Endpoint -> SQL Injection -> Database")
        
    if any("auth" in f.lower() for f in file_data.keys()):
        nodes.append({"id": "Auth Module"})
        links.append({"source": "Start (Attacker)", "target": "Auth Module", "type": "Brute Force"})
        paths.append("Auth Module -> Brute Force -> Account Takeover")
        
    if not paths:
        nodes.append({"id": "Web App"})
        links.append({"source": "Start (Attacker)", "target": "Web App", "type": "XSS"})
        paths.append("Web App -> XSS -> User Session Compromise")

    vuln_scan = [
        {"vulnerability": "Outdated Dependency", "severity": random.choice(["Low", "Medium", "High"])},
        {"vulnerability": "Insecure CORS Policy", "severity": random.choice(["Low", "Medium"])}
    ]
        
    return {
        "attack_paths": paths,
        "graph": {
            "nodes": nodes,
            "links": links
        },
        "vulnerabilities": vuln_scan
    }
