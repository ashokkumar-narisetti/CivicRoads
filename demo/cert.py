import sys,ipaddress,datetime
from pathlib import Path
from cryptography import x509
from cryptography.hazmat.primitives import serialization,hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID,ExtendedKeyUsageOID
ip=ipaddress.ip_address(sys.argv[1])
assert ip.is_private and ip.version==4
d=Path(sys.argv[2])
now=datetime.datetime.now(datetime.timezone.utc)
ca_path=d/'CivicRoads-local.crt'
if (d/'server.pem').exists() and ca_path.exists() and (d/'server.key').exists():
    leaf=x509.load_pem_x509_certificate((d/'server.pem').read_bytes())
    ca=x509.load_pem_x509_certificate(ca_path.read_bytes())
    leaf.verify_directly_issued_by(ca)
    if ip in leaf.extensions.get_extension_for_class(x509.SubjectAlternativeName).value.get_values_for_type(x509.IPAddress) and leaf.not_valid_after_utc>now+datetime.timedelta(hours=1):
        sys.exit(0)
def name(v):return x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,v)])
def base(key,label):
    return x509.CertificateBuilder().subject_name(name(label)).public_key(key.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now-datetime.timedelta(minutes=5)).not_valid_after(now+datetime.timedelta(days=30))
issuer='CivicRoads temporary academic CA'
private=ec.generate_private_key(ec.SECP256R1())
server=ec.generate_private_key(ec.SECP256R1())
ca=base(private,issuer).issuer_name(name(issuer)).add_extension(x509.BasicConstraints(ca=True,path_length=0),True).add_extension(x509.KeyUsage(False,False,False,False,False,True,True,False,False),True).sign(private,hashes.SHA256())
cert=base(server,str(ip)).issuer_name(name(issuer)).add_extension(x509.BasicConstraints(False,None),True).add_extension(x509.SubjectAlternativeName([x509.IPAddress(ip)]),False).add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]),False).sign(private,hashes.SHA256())
pem=serialization.Encoding.PEM
ca_path.write_bytes(ca.public_bytes(pem))
(d/'server.key').write_bytes(server.private_bytes(pem,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
(d/'server.pem').write_bytes(cert.public_bytes(pem))
