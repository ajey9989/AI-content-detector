import torch, os, numpy as np
from transformers import AutoTokenizer, AutoModelForSequenceClassification
n='Hello-SimpleAI/chatgpt-detector-roberta'
tok=AutoTokenizer.from_pretrained(n,local_files_only=True); m=AutoModelForSequenceClassification.from_pretrained(n,local_files_only=True).eval()
out="models/detector"  # then split model_int8.onnx into <100MB .part1/.part2 files (see README); os.makedirs(out,exist_ok=True)
d=tok(["hello world this is a test","another"],return_tensors="pt",padding=True)
torch.onnx.export(m,(d["input_ids"],d["attention_mask"]),f"{out}/model_fp32.onnx",input_names=["input_ids","attention_mask"],output_names=["logits"],
  dynamic_axes={"input_ids":{0:"b",1:"s"},"attention_mask":{0:"b",1:"s"},"logits":{0:"b"}},opset_version=17,dynamo=False)
from onnxruntime.quantization import quantize_dynamic, QuantType
quantize_dynamic(f"{out}/model_fp32.onnx",f"{out}/model_int8.onnx",weight_type=QuantType.QInt8)
os.remove(f"{out}/model_fp32.onnx")
tok.save_pretrained(out)
import json; json.dump({"id2label":m.config.id2label,"max_length":512},open(f"{out}/meta.json","w"))
print({f:round(os.path.getsize(f"{out}/{f}")/1e6,1) for f in os.listdir(out)})
